#!/usr/bin/env bash

set -euo pipefail

# Continue accepting the old --no-tag argument for existing callers.
if [[ $# -lt 1 || $# -gt 2 || ( $# -eq 2 && "$2" != "--no-tag" ) ]]; then
  echo "Usage: $0 <version>"
  exit 1
fi

VERSION="$1"

if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Version must be semver-like: X.Y.Z"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

node --input-type=module - "$VERSION" <<'EOF'
import {readFileSync, writeFileSync} from 'node:fs';
import {androidVersionName} from './scripts/verify-release.mjs';

const version = process.argv[2];
const files = [
  'package.json', 'apps/iitc-iris/package.json', 'apps/iitc-iris/manifest.json', 'package-lock.json',
];
const updated = files.map(file => {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  json.version = version;
  if (file === 'package-lock.json') {
    json.packages[''].version = version;
    json.packages['apps/iitc-iris'].version = version;
  }
  return [file, `${JSON.stringify(json, null, 2)}\n`];
});

const gradle = 'apps/android/app/build.gradle';
const android = readFileSync(gradle, 'utf8');
if (!androidVersionName.test(android)) throw new Error(`Could not find versionName in ${gradle}.`);
updated.push([gradle, android.replace(androidVersionName, (_, before, oldVersion, after) => `${before}${version}${after}`)]);
for (const [file, contents] of updated) writeFileSync(file, contents);
EOF

echo "Updated version to $VERSION"
