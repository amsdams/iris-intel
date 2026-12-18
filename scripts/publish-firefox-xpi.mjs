import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const publicName = 'iitc-iris-firefox-signed.xpi';
const addonId = 'iitc-iris@iris.debug';

function gh(...args) {
  return execFileSync('gh', args, {maxBuffer: 200 * 1024 * 1024});
}

function signedVersion(path) {
  const manifest = JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.json'], {encoding: 'utf8'}));
  const files = execFileSync('unzip', ['-Z1', path], {encoding: 'utf8'}).split('\n');
  const version = manifest.version;
  if (manifest.browser_specific_settings?.gecko?.id !== addonId || !files.includes('META-INF/mozilla.rsa') ||
      typeof version !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version)) {
    throw new Error(`${basename(path)} is not a signed IRIS release package.`);
  }
  return version;
}

function isNewer(version, previous) {
  const current = version.split('.').map(BigInt);
  const prior = previous.split('.').map(BigInt);
  const difference = current.findIndex((part, index) => part !== prior[index]);
  return difference !== -1 && current[difference] > prior[difference];
}

async function publish(source) {
  const repo = process.env.GITHUB_REPOSITORY;
  const version = process.env.REQUESTED_VERSION;
  if (signedVersion(source) !== version) {
    throw new Error('The signed XPI version does not match the requested release.');
  }
  const digest = `sha256:${createHash('sha256').update(readFileSync(source)).digest('hex')}`;
  const endpoint = `repos/${repo}/releases/assets`;
  const attempt = `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`;
  const stagedName = `iitc-iris-firefox-signed-pending-${attempt}.xpi`;
  const previousName = `iitc-iris-firefox-signed-previous-${attempt}.xpi`;

  function findAsset(name) {
    const release = JSON.parse(gh('api', `repos/${repo}/releases/tags/latest`));
    return release.assets.find(asset => asset.name === name);
  }

  function rename(asset, name, label) {
    return JSON.parse(gh('api', '--method', 'PATCH', `${endpoint}/${asset.id}`,
      '-f', `name=${name}`, '-f', `label=${label}`));
  }

  const existing = findAsset(publicName);
  if (existing?.digest === digest) {
    console.log(`Firefox ${version} is already published.`);
    return;
  }

  const directory = mkdtempSync(join(tmpdir(), 'iris-firefox-publish-'));
  try {
    if (existing) {
      const previous = join(directory, publicName);
      writeFileSync(previous, gh('api', '--header', 'Accept: application/octet-stream', `${endpoint}/${existing.id}`));
      if (!isNewer(version, signedVersion(previous))) {
        throw new Error('The public Firefox download is already at this version or newer.');
      }
    }

    const stagedFile = join(directory, stagedName);
    copyFileSync(source, stagedFile);
    gh('release', 'upload', 'latest', stagedFile, '--repo', repo);
    let staged;
    for (let lookup = 0; lookup < 6; lookup += 1) {
      staged = findAsset(stagedName);
      if (staged?.digest) break;
      if (lookup < 5) await delay(2000);
    }
    if (staged?.state !== 'uploaded' || staged.digest !== digest) {
      throw new Error('GitHub did not report the expected digest for the staged XPI.');
    }
    if (staged.content_type !== 'application/x-xpinstall') {
      throw new Error('GitHub did not store the staged asset as a Firefox install package.');
    }

    // GitHub requires unique asset names. Keep the previous bytes until promotion succeeds.
    let published;
    try {
      if (existing) rename(existing, previousName, 'Previous signed Firefox build');
      published = rename(staged, publicName, `Install Firefox extension ${version}`);
    } catch (error) {
      if (existing && !findAsset(publicName)) rename(existing, publicName, existing.label ?? '');
      throw error;
    }
    if (published.name !== publicName || published.digest !== digest) {
      throw new Error('GitHub did not confirm the promoted Firefox asset and digest.');
    }
    if (existing) gh('api', '--method', 'DELETE', `${endpoint}/${existing.id}`);
    console.log(`Firefox ${version} published at ${published.browser_download_url}`);
  } finally {
    rmSync(directory, {recursive: true, force: true});
  }
}

try {
  await publish(process.argv[2]);
} catch (error) {
  console.error(`::error::Firefox publication failed: ${error.message}`);
  process.exitCode = 1;
}
