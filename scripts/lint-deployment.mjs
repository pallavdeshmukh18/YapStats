import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { ESLint } = createRequire(new URL('../backend/package.json', import.meta.url))('eslint');
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../', import.meta.url)), overrideConfigFile: fileURLToPath(new URL('../eslint.config.js', import.meta.url)) });
const results = await eslint.lintFiles(['api', 'config', 'scripts']);
const formatter = await eslint.loadFormatter('stylish');
const output = formatter.format(results);
if (output) console.log(output);
if (results.some(result => result.errorCount)) process.exitCode = 1;
