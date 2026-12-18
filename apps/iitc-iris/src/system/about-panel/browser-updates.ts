import {version} from '../../../package.json';

const REPOSITORY_API = 'https://api.github.com/repos/amsdams/iris-intel';
const RELEASE_API = `${REPOSITORY_API}/releases/tags`;
const RELEASES = 'https://github.com/amsdams/iris-intel/releases/tag';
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

async function readReleaseJson(url: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal});
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`Release metadata request failed (${response.status})`);
  return response.json() as Promise<unknown>;
}

function readSnapshotTag(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (value && typeof value === 'object' && 'ref' in value && value.ref === 'refs/tags/latest' &&
      'object' in value && value.object && typeof value.object === 'object' &&
      'type' in value.object && value.object.type === 'commit' && 'sha' in value.object &&
      typeof value.object.sha === 'string' && /^[a-f0-9]{40}$/.test(value.object.sha)) return `iris-build-${value.object.sha}`;
  throw new Error('Invalid rolling release pointer');
}

export interface BrowserUpdateResult {
  message: string;
  releaseUrl?: string;
}

export async function checkBrowserUpdates(signal: AbortSignal, installed = getInstalledBrowserBuild()): Promise<BrowserUpdateResult> {
  const tag = readSnapshotTag(await readReleaseJson(`${REPOSITORY_API}/git/ref/tags/latest`, signal));
  const snapshot = tag ? await readReleaseJson(`${RELEASE_API}/${tag}`, signal) : undefined;
  const published = readPublishedBuild(snapshot === undefined ? await readReleaseJson(`${RELEASE_API}/latest`, signal) : snapshot);
  if (!published) return {message: 'The current release has no browser build information. Open Releases to check manually.'};
  const order = versionOrder(installed, published);
  const versionLabel = `${published.version} (build ${published.build})`;
  const releaseUrl = snapshot && tag ? `${RELEASES}/${tag}` : undefined;
  if (order === undefined) return {message: `Latest browser build: ${versionLabel}. This installation has no build number to compare.`, releaseUrl};
  if (order > 0) return {message: `Browser update available: ${versionLabel}.`, releaseUrl: releaseUrl ?? `${RELEASES}/latest`};
  if (order < 0) return {message: `This installation is newer than the published browser build (${versionLabel}).`};
  return {message: `You have the latest browser build (${versionLabel}).`};
}
