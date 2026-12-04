import { readFile } from 'node:fs/promises';
import { ESLint } from 'eslint';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((m) => !/\btype\s*=\s*["']application\/json["']/i.test(m[1]))
  .map((m) => m[2])
  .filter((code) => code.trim());
if (blocks.length !== 1) throw new Error('Expected exactly one inline application script.');
const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [{
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script' },
    rules: {
      'no-redeclare': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error'
    }
  }]
});
const results = await eslint.lintText(blocks[0], { filePath: 'trainlog-inline.js' });
const formatter = await eslint.loadFormatter('stylish');
const report = formatter.format(results);
if (report) process.stdout.write(report);
const errors = results.reduce((sum, result) => sum + result.errorCount, 0);
if (errors) process.exitCode = 1;
else process.stdout.write('ESLint passed: no redeclared names or duplicate keys/cases.\n');
