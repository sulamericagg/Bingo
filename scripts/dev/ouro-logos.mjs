// folha com os logotipos das empresas em tamanho grande e pequeno:  node scripts/dev/ouro-logos.mjs <foto.png>
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const r = await build({ stdin: { contents: "import {LOGOS,COLORS,logoSvg,drawDoor} from './src/games/ouro/company/firm'; document.body.style.cssText='margin:10px;background:#3a4048;font:14px sans-serif;color:#fff'; LOGOS.forEach((l,i)=>{const d=document.createElement('div');d.style.cssText='display:inline-block;width:150px;text-align:center;margin:6px';d.innerHTML=logoSvg(l,COLORS[i%COLORS.length],110)+logoSvg(l,COLORS[i%COLORS.length],28)+'<br>'+l;document.body.append(d)}); for(const f of [{name:'Pé na Estrada',logo:'aguia',color:'#c2261c'},{name:'Transportadora Boa',logo:'montanha',color:'#f1ede2'}]){const c=document.createElement('canvas');c.width=512;c.height=310;drawDoor(c.getContext('2d'),512,310,f);c.style.width='220px';document.body.append(c)}", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, banner: { js: 'var __glob = () => ({});' }, write: false, format: 'iife', outfile: 'x.js', loader: { '.css': 'empty', '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.svg': 'empty' }, define: { 'import.meta.env': '{}', 'import.meta.glob': '__glob', __APP_VERSION__: '""', 'import.meta.url': '""' }, logLevel: 'error' });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
p.on('pageerror', (e) => console.log(e.message.slice(0, 200)));
await p.route('**', (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }));
await p.goto('http://logos.local/'); // página de verdade: about:blank não tem localStorage
await p.addScriptTag({ content: r.outputFiles.find((f) => f.path.endsWith('.js')).text });
await p.screenshot({ path: process.argv[2] });
await b.close();
