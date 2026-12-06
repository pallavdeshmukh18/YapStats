import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const packages = lock.packages;
assert.equal(lock.lockfileVersion, 3, 'Expected the root npm v3 lockfile.');
const native = /^(?:lightningcss-|@tailwindcss\/oxide-|@rollup\/rollup-|@rolldown\/binding-|@esbuild\/|@oxc-parser\/binding-|@unrs\/resolver-binding-)/u;
function resolve(parent, name) {
  let folder = parent;
  while (true) {
    const key = (folder ? folder + '/' : '') + 'node_modules/' + name;
    if (packages[key]) return [key, packages[key]];
    if (!folder) return null;
    folder = path.posix.dirname(folder);
    if (folder === '.') folder = '';
  }
}
let checked = 0;
for (const [parent, entry] of Object.entries(packages)) {
  for (const [name, version] of Object.entries(entry.optionalDependencies ?? {})) {
    if (!native.test(name)) continue;
    const found = resolve(parent, name);
    assert(found, `Missing optional native package: ${name}, requested by ${parent}. Regenerate from an empty dependency tree.`);
    assert.equal(found[1].version, version, `Native version mismatch: ${name}`);
    assert(found[1].integrity && found[1].resolved, `Incomplete registry metadata: ${name}`);
    assert.equal(found[1].optional, true, `Expected optional native dependency: ${name}`);
    checked++;
  }
}
for (const [parentName, child] of [
  ['lightningcss', 'lightningcss-linux-x64-gnu'],
  ['@tailwindcss/oxide', '@tailwindcss/oxide-linux-x64-gnu'],
  ['rolldown', '@rolldown/binding-linux-x64-gnu'],
]) {
  const parents = Object.entries(packages).filter(([p]) => p.endsWith('node_modules/' + parentName));
  assert(parents.length, `Expected installed build tool: ${parentName}`);
  for (const [parent] of parents) {
    const found = resolve(parent, child);
    assert(found, `Missing Linux x64 GNU binding: ${child}`);
    assert(found[1].os?.includes('linux') && found[1].cpu?.includes('x64'), `Incorrect platform metadata: ${child}`);
  }
}
console.log(`Verified ${checked} native optional dependency references, including Linux x64 GNU Lightning CSS, Tailwind Oxide and Rolldown.`);
