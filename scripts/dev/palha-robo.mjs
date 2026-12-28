// Robô de equilíbrio do Palheiro Maluco: node scripts/dev/palha-robo.mjs [n=1] [h=5] [s=1,2,3] [log=0]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const out = join(mkdtempSync(join(tmpdir(), 'palha-')), 'robo.mjs');
await build({ entryPoints: [new URL('./palha-robo.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
await import(out);
