const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {zipDirectory} = require('./build-zip.cjs');

const root = path.resolve(__dirname, '../..');
const app = 'apps/iitc-iris';
const core = 'packages/iitc-core';
const sourcePaths = [
  '.nvmrc', 'LICENSE', 'CREDITS.md', 'package.json', 'package-lock.json', 'tsconfig.json', 'scripts/web-build.mjs',
  `${app}/package.json`, `${app}/manifest.json`, `${app}/vite.config.ts`, `${app}/vite.page-map.config.ts`,
  `${app}/copy-assets.cjs`, `${app}/build-zip.cjs`, `${app}/tsconfig.json`, `${app}/src`, `${app}/assets`,
  `${core}/package.json`, `${core}/tsconfig.json`, `${core}/src`,
];

async function packageFirefoxReview() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-firefox-review-'));
  try {
    const source = path.join(temp, 'source');
    fs.mkdirSync(source);
    const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...sourcePaths],
      {cwd: root, encoding: 'utf8'}).split('\0').filter(Boolean);
    for (const file of new Set(files)) {
      const input = path.join(root, file);
      const info = fs.lstatSync(input, {throwIfNoEntry: false});
      if (!info) continue; // A tracked input may have been deleted in the working tree.
      if (!info.isFile()) throw new Error(`Unsupported source file: ${file}`);
      const destination = path.join(source, file);
      fs.mkdirSync(path.dirname(destination), {recursive: true});
      fs.copyFileSync(input, destination);
    }

    const npm = process.env.npm_execpath;
    const npmVersion = execFileSync(process.execPath, [npm, '--version'], {encoding: 'utf8'}).trim();
    fs.writeFileSync(path.join(source, 'README.md'), [
      '# IITC IRIS Firefox build', '',
      `Built on ${os.type()} ${os.release()} (${process.arch}) with Node.js ${process.version} and npm ${npmVersion}.`,
      'Node.js is available from https://nodejs.org/en/download. The included lockfile pins the dependencies.', '',
      'From the extracted source directory, run:', '',
      '```sh', 'npm ci --include=dev', 'npm run package:firefox -w apps/iitc-iris', '```', '',
      'The unsigned XPI is in `apps/iitc-iris/builds/`.', '',
    ].join('\n'));
    const sourceZip = path.join(temp, 'source.zip');
    await zipDirectory(source, sourceZip);

    // Use the archived inputs and lockfile, independent of the local install and Vite overrides.
    const env = Object.fromEntries(Object.entries(process.env)
      .filter(([key]) => !key.startsWith('VITE_') && key !== 'NODE_ENV'));
    const options = {cwd: source, env, stdio: 'inherit'};
    execFileSync(process.execPath, [npm, 'ci', '--include=dev'], options);
    execFileSync(process.execPath, [npm, 'run', 'package:firefox', '-w', app], options);

    const output = path.join(source, app, 'builds');
    const xpi = fs.readdirSync(output).find(file => file.endsWith('.xpi'));
    if (!xpi) throw new Error('The Firefox build did not produce an XPI.');
    const destination = path.join(__dirname, 'builds');
    fs.mkdirSync(destination, {recursive: true});
    const matchingSource = path.join(destination, `${path.basename(xpi, '.xpi')}-source.zip`);
    fs.copyFileSync(sourceZip, matchingSource);
    fs.copyFileSync(path.join(output, xpi), path.join(destination, xpi));
    console.log(`Firefox XPI: ${path.join(destination, xpi)}\nMozilla review source: ${matchingSource}`);
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}

packageFirefoxReview().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
