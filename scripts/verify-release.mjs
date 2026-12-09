import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const androidVersionName = /^([ \t]*versionName[ \t]*=[ \t]*')(\d+\.\d+\.\d+)((?:-[\w.-]+)?')/m;

/** Check the source tree before any packaging or signing starts. */
export function verifyReleaseVersions(directory) {
  const read = path => JSON.parse(readFileSync(resolve(directory, path), 'utf8'));
  const root = read('package.json').version;
  const app = read('apps/iitc-iris/package.json').version;
  const manifest = read('apps/iitc-iris/manifest.json').version;
  const lock = read('package-lock.json');
  const android = readFileSync(resolve(directory, 'apps/android/app/build.gradle'), 'utf8').match(androidVersionName)?.[2];
  if (!/^\d+\.\d+\.\d+$/.test(root) ||
      [app, manifest, lock.version, lock.packages[''].version, lock.packages['apps/iitc-iris'].version, android]
        .some(version => version !== root)) {
    throw new Error('Root/app packages, manifest, lockfile, and Android version base must match; run npm run version:bump.');
  }
  return root;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Verified release versions: ${verifyReleaseVersions(process.cwd())}`);
}
