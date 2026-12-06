// Build exported worker APIs without changing the application's UI entry point.
import { build } from 'vite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { frontendRoot } from './compile.mjs'
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'yapstats-workers-'))
try {
  await build({ configFile: false, root: frontendRoot, worker: { format: 'es' }, build: { outDir: folder, emptyOutDir: true, lib: { entry: { processing: frontendRoot + '/src/features/processing/index.ts', ingestion: frontendRoot + '/src/features/chat/ingestion/index.ts' }, formats: ['es'] } } })
  const workers = fs.readdirSync(path.join(folder, 'assets')).filter(name => /(?:import|process)\.worker.*\.js$/u.test(name))
  if (workers.length !== 2) throw new Error('Expected both worker bundles')
  console.log('Verified both production worker bundles.')
} finally { fs.rmSync(folder, { recursive: true }) }
