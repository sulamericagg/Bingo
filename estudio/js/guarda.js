// Guarda tudo no proprio aparelho (IndexedDB). Nada sai daqui sem a pessoa mandar.
let bd; const abre=()=>bd??=new Promise((r,e)=>{ const q=indexedDB.open('choccofun-estudio',1); q.onupgradeneeded=()=>{ q.result.createObjectStore('projetos',{keyPath:'id'}); q.result.createObjectStore('arquivos'); }; q.onsuccess=()=>{ r(q.result); navigator.storage?.persist?.().catch(()=>{}); }; q.onerror=()=>{ bd=null; e(q.error); }; });
const faz=async(loja,modo,f)=>{ const b=await abre(); return new Promise((r,e)=>{ const t=b.transaction(loja,modo),q=f(t.objectStore(loja)); t.oncomplete=()=>r(q?.result); t.onerror=t.onabort=()=>e(t.error||Error('falha ao guardar')); }); };
const faixa=id=>IDBKeyRange.bound(id+'/',id+'/\uffff');
export const projetos=()=>faz('projetos','readonly',s=>s.getAll()).then(l=>l.sort((a,b)=>b.alterado-a.alterado));
export const projeto=id=>faz('projetos','readonly',s=>s.get(id));
export const salva=p=>faz('projetos','readwrite',s=>s.put(p));
export const le=(id,nome)=>faz('arquivos','readonly',s=>s.get(id+'/'+nome));
export const poe=(id,nome,blob)=>faz('arquivos','readwrite',s=>s.put(blob,id+'/'+nome));
export const arquivos=id=>faz('arquivos','readonly',s=>s.getAllKeys(faixa(id))).then(l=>l.map(k=>k.slice(id.length+1)));
export const tira=(id,nome)=>faz('arquivos','readwrite',s=>s.delete(id+'/'+nome));
export async function apaga(id){ await faz('arquivos','readwrite',s=>s.delete(faixa(id))); await faz('projetos','readwrite',s=>s.delete(id)); }
export const espaco=async()=>{ try{ const e=await navigator.storage.estimate(); return {usado:e.usage||0,livre:Math.max(0,(e.quota||0)-(e.usage||0))}; }catch{ return null; } };
