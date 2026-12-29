// Fotos das plantas: node scripts/dev/flora.mjs <pasta> [ids,separados]   DIST=22,90 (m)   IDS por folha
import { spawnSync } from 'node:child_process';
const [, , out, ids = ''] = process.argv;
const r = spawnSync(process.execPath, ['scripts/dev/brasil-shots.mjs', out, ...(process.env.DIST ?? '30,110').split(',').map((d) => `flora@${d}`)], { stdio: 'inherit', env: { ...process.env, PAGINA: 'flora', IDS: ids } });
process.exit(r.status ?? 1);
