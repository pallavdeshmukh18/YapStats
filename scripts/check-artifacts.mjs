import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const dotenv = createRequire(new URL('../backend/package.json', import.meta.url))('dotenv');
const roots = process.argv.slice(2).length ? process.argv.slice(2) : ['frontend/dist', '.vercel/output'];
const secrets = new Set(Object.entries(process.env).filter(([key, value]) => /(?:API_KEY|SECRET|PASSWORD|TOKEN)$/u.test(key) && value.length >= 8).map(([, value]) => value));
for (const file of ['.env', '.env.local', 'backend/.env', 'backend/.env.local', 'frontend/.env', 'frontend/.env.local']) {
  if (fs.existsSync(file)) for (const [key, value] of Object.entries(dotenv.parse(fs.readFileSync(file)))) if (/(?:API_KEY|SECRET|PASSWORD|TOKEN)$/u.test(key) && value.length >= 8) secrets.add(value);
}
const hashes = new Set(['personal.txt', 'group.txt', 'android_grp.txt'].filter(f => fs.existsSync(f)).map(f => createHash('sha256').update(fs.readFileSync(f)).digest('hex')));
const bad = [], inspected = [];
function walk(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isSymbolicLink()) { const real = fs.realpathSync(file); if (!real.includes('node_modules')) bad.push(file + ' (unexpected symlink)'); continue; }
    if (entry.isDirectory()) { walk(file); continue; }
    const normalized = file.replaceAll('\\', '/');
    if (/(?:^|\/)(?:\.env[^/]*|personal\.txt|group\.txt|android_grp\.txt|__tests__|__fixtures__|coverage)(?:\/|$)/u.test(normalized)) bad.push(file + ' (excluded source)');
    const bytes = fs.readFileSync(file);
    if (hashes.has(createHash('sha256').update(bytes).digest('hex')) || [...secrets].some(secret => bytes.includes(Buffer.from(secret)))) bad.push(file + ' (private content)');
    inspected.push(file);
  }
}
for (const root of roots) if (fs.existsSync(root)) walk(root);
if (!inspected.length) throw Error('No build artifacts found. Run npm run build first.');
if (bad.length) throw Error('Artifact privacy check failed: ' + [...new Set(bad)].join(', '));
console.log(`Verified ${inspected.length} artifact files: no private exports, environment files or configured secret values.`);
