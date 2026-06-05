const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const checkOnly = process.argv.includes('--check');
const configPath = path.join(root, 'app-config.json');
const packagePath = path.join(root, 'package.json');
const manifestPath = path.join(root, 'manifest.xml');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function buildManifest(config) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<BlackmagicDesign>\n    <Plugin>\n        <Id>${config.pluginId}</Id>\n        <Name>${config.name}</Name>\n        <Version>${config.version}</Version>\n        <Description>${config.description}</Description>\n        <FilePath>main.js</FilePath>\n    </Plugin>\n</BlackmagicDesign>\n`;
}

function assertField(config, field) {
  if (!config[field] || typeof config[field] !== 'string') {
    throw new Error(`app-config.json requires a string ${field}.`);
  }
}

const config = readJson(configPath);
assertField(config, 'pluginId');
assertField(config, 'name');
assertField(config, 'version');
assertField(config, 'description');

const pkg = readJson(packagePath);
const nextPackage = {
  ...pkg,
  version: config.version,
  description: config.description,
  author: config.author || pkg.author
};
const nextPackageText = stableJson(nextPackage);
const currentPackageText = fs.readFileSync(packagePath, 'utf8');
const nextManifestText = buildManifest(config);
const currentManifestText = fs.existsSync(manifestPath)
  ? fs.readFileSync(manifestPath, 'utf8')
  : '';

const mismatches = [];
if (currentPackageText.replace(/\r\n/g, '\n') !== nextPackageText) {
  mismatches.push('package.json');
}
if (currentManifestText.replace(/\r\n/g, '\n') !== nextManifestText) {
  mismatches.push('manifest.xml');
}

if (checkOnly) {
  if (mismatches.length) {
    console.error(`Config sync failed: ${mismatches.join(', ')} differs from app-config.json.`);
    process.exit(1);
  }
  console.log(`Config sync ok: ${config.name} v${config.version}.`);
  process.exit(0);
}

if (mismatches.includes('package.json')) {
  fs.writeFileSync(packagePath, nextPackageText, 'utf8');
}
if (mismatches.includes('manifest.xml')) {
  fs.writeFileSync(manifestPath, nextManifestText, 'utf8');
}

console.log(
  mismatches.length
    ? `Synced ${mismatches.join(', ')} from app-config.json.`
    : `Config already synced: ${config.name} v${config.version}.`
);
