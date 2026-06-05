const fs = require('node:fs');
const path = require('node:path');

const scriptPath = path.join(__dirname, 'install-resolve-plugin.ps1');
const source = fs.readFileSync(scriptPath, 'utf8');
const forbiddenPatterns = [
  /Remove-Item\s+[^\r\n]*(?:-Recurse|\/s)/i,
  /robocopy\s+[^\r\n]*\/MIR/i,
  /cmd\s+\/c\s+(?:del|rmdir)/i
];

const matched = forbiddenPatterns.find((pattern) => pattern.test(source));
if (matched) {
  console.error(`Install script safety check failed: matched ${matched}.`);
  process.exit(1);
}

if (!source.includes('Assert-SafeTarget')) {
  console.error('Install script safety check failed: Assert-SafeTarget is missing.');
  process.exit(1);
}

console.log('Install script safety ok: no recursive target deletion detected.');
