import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {verifyReleaseVersions} from './verify-release.mjs';

function source(t, change = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'iris-release-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const files = {
    'package.json': {version: '1.2.3'},
    'apps/iitc-iris/package.json': {version: '1.2.3'},
    'apps/iitc-iris/manifest.json': {version: '1.2.3'},
    'package-lock.json': {version: '1.2.3', packages: {'': {version: '1.2.3'}, 'apps/iitc-iris': {version: '1.2.3'}}},
    'apps/android/app/build.gradle': "    versionName = '1.2.3-alpha' + (System.getenv('BUILD_SHA') ?: '')\n",
    ...change,
  };
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, file)), {recursive: true});
    writeFileSync(join(directory, file), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return directory;
}

test('accepts matching versions across web and Android', t => {
  assert.equal(verifyReleaseVersions(source(t)), '1.2.3');
});
test('the version bump updates all release inputs and preserves the Android suffix', t => {
  const directory = source(t);
  const scripts = join(directory, 'scripts');
  mkdirSync(scripts);
  for (const file of ['release-version.sh', 'verify-release.mjs']) {
    copyFileSync(new URL(file, import.meta.url), join(scripts, file));
  }
  execFileSync('bash', [join(scripts, 'release-version.sh'), '1.2.4'], {cwd: directory});
  assert.equal(verifyReleaseVersions(directory), '1.2.4');
  assert.equal(readFileSync(join(directory, 'apps/android/app/build.gradle'), 'utf8'),
    "    versionName = '1.2.4-alpha' + (System.getenv('BUILD_SHA') ?: '')\n");
});
test('rejects a mismatched Android version base before signing', t => {
  const directory = source(t, {'apps/android/app/build.gradle': "versionName = '1.2.4-alpha'\n"});
  assert.throws(() => verifyReleaseVersions(directory), /must match/);
});
for (const file of ['package.json', 'apps/iitc-iris/package.json', 'apps/iitc-iris/manifest.json', 'package-lock.json']) {
  test(`rejects a version mismatch in ${file}`, t => {
    const replacement = file === 'package-lock.json'
      ? {version: '1.2.3', packages: {'': {version: '1.2.3'}, 'apps/iitc-iris': {version: '9.0.0'}}}
      : {version: '9.0.0'};
    assert.throws(() => verifyReleaseVersions(source(t, {[file]: replacement})), /must match/);
  });
}
