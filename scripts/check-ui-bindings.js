const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'ui', 'index.html'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'ui', 'renderer.js'), 'utf8');

const ids = [...html.matchAll(/\bid=(["'])([^"']+)\1/g)].map((match) => match[2]);
const idSet = new Set(ids);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

const referencedIds = [
  ...renderer.matchAll(/getElementById\((["'])([^"']+)\1\)/g),
].map((match) => match[2]);
const missingIds = [...new Set(referencedIds.filter((id) => !idSet.has(id)))];

if (duplicateIds.length || missingIds.length) {
  if (duplicateIds.length) {
    console.error(`Duplicate HTML ids: ${duplicateIds.join(', ')}`);
  }
  if (missingIds.length) {
    console.error(`Renderer references missing HTML ids: ${missingIds.join(', ')}`);
  }
  process.exit(1);
}

console.log(`UI bindings ok: ${idSet.size} ids, ${referencedIds.length} renderer references.`);
