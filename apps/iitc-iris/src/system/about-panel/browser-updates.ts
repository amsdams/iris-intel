import {version} from '../../../package.json';

const RELEASE_API = 'https://api.github.com/repos/amsdams/iris-intel/releases/tags/latest';
const BROWSER_ASSETS = ['iitc-iris-chrome.zip', 'iitc-iris-firefox.xpi'];

interface BrowserBuild {
  version: string;
  build?: number;
}

function readBuildNumber(value: string | undefined): number | undefined {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

export function getInstalledBrowserBuild(): BrowserBuild {
  const manifest = typeof chrome === 'undefined' ? undefined : chrome.runtime?.getManifest?.();
  const installedVersion = manifest?.version ?? version;
  const stamp = /^(\d+\.\d+\.\d+) \(build ([1-9]\d*)\)$/.exec(manifest?.version_name ?? '');
  return {version: installedVersion, build: stamp?.[1] === installedVersion ? readBuildNumber(stamp[2]) : undefined};
}

function readPublishedBuild(value: unknown): BrowserBuild | undefined {
  if (!value || typeof value !== 'object' || !('body' in value) || typeof value.body !== 'string' ||
      !('assets' in value) || !Array.isArray(value.assets)) return undefined;
  const assets: unknown[] = value.assets;
  if (!BROWSER_ASSETS.every(name => assets.some(asset => asset !== null && typeof asset === 'object' &&
      'name' in asset && asset.name === name && 'state' in asset && asset.state === 'uploaded'))) return undefined;
  const match = /^<!-- iris-browser-build: (\d+\.\d+\.\d+) ([1-9]\d*) -->\r?$/m.exec(value.body);
  const build = readBuildNumber(match?.[2]);
  return match && build !== undefined ? {version: match[1], build} : undefined;
}

function versionOrder(installed: BrowserBuild, published: BrowserBuild): number | undefined {
  const local = installed.version.split('.').map(Number);
  const latest = published.version.split('.').map(Number);
  const difference = latest[0] - local[0] || latest[1] - local[1] || latest[2] - local[2];
  if (difference) return difference;
  return installed.build !== undefined && published.build !== undefined ? published.build - installed.build : undefined;
}

export async function checkBrowserUpdates(signal: AbortSignal, installed = getInstalledBrowserBuild()): Promise<string> {
  const response = await fetch(RELEASE_API, {credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal});
  if (!response.ok) throw new Error(`Release metadata request failed (${response.status})`);
  const published = readPublishedBuild(await response.json());
  if (!published) return 'The current release has no browser build information. Open Releases to check manually.';
  const order = versionOrder(installed, published);
  const versionLabel = `${published.version} (build ${published.build})`;
  if (order === undefined) return `Latest browser build: ${versionLabel}. This installation has no build number to compare.`;
  if (order > 0) return `Browser update available: ${versionLabel}. Open Releases to download it.`;
  if (order < 0) return `This installation is newer than the published browser build (${versionLabel}).`;
  return `You have the latest browser build (${versionLabel}).`;
}
