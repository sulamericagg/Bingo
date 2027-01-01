// O que esta aberto agora: projeto, tempo, selecao. Todas as telas olham para ca.
import * as G from './guarda.js'; import {Historico,fim,arquivosDe,ordena} from './modelo.js'; import {Midia} from './midia.js'; import * as S from './som.js'; import {recado} from './ui.js';
export const E={p:null,t:0,sel:null,aba:'',tocando:false,palco:null,midia:new Midia,sujo:true,alca:null};
const ouv={}; export const quando=(n,f)=>(ouv[n]??=[]).push(f); export const avisa=(n,x)=>{ for(const f of ouv[n]||[]) f(x); };
E.midia.ao=()=>{E.sujo=true;};
let hist,sT,salvando=Promise.resolve(); const guarda=()=>{ const p=E.p; if(!p) return salvando; p.alterado=Date.now(); const c=structuredClone(p); return salvando=salvando.then(()=>G.salva(c)).catch(e=>{ console.warn('salvar',e); recado('Não consegui salvar. Veja se ainda há espaço no celular.',5); }); };
export const salvaJa=()=>{ clearTimeout(sT); return guarda(); }; addEventListener('pagehide',salvaJa); document.addEventListener('visibilitychange',()=>document.hidden&&salvaJa());
// mudou o projeto: salva sozinho, marca o desfazer e redesenha. leve: no meio de um arrasto (sem marca)
export function mudou({leve=false,quem=false}={}){ const p=E.p; if(!p) return; E.sujo=true; if(leve) return; for(const a of p.elenco) ordena(a.chaves); for(const k of ['planos','falas','legendas','eventos','notas']) ordena(p[k]); hist.marca(p); clearTimeout(sT); sT=setTimeout(guarda,350); if(quem) iguala(); avisa('mudou'); }
export const iguala=()=>E.palco?.iguala(E.p).then(()=>{E.sujo=true;avisa('igual');}).catch(e=>{ recado(e.message,5); });
export const historia=()=>({volta:!!hist?.volta,refaz:!!hist?.refaz});
export function desfaz(d=-1){ const q=hist?.vai(d); if(!q) return; para(); E.p=q; if(E.sel&&!acha(E.sel)) E.sel=null; clearTimeout(sT); sT=setTimeout(guarda,350); E.sujo=true; iguala(); avisa('mudou'); avisa('sel'); }
export async function abre(id){ const p=await G.projeto(id); if(!p) throw Error('Projeto não encontrado.'); S.esquece(); E.midia.esquece(); E.p=p; E.t=0; E.sel=null; hist=new Historico(p); // joga fora gravacoes que ninguem usa mais
 const usa=arquivosDe(p); G.arquivos(id).then(l=>l.forEach(a=>{ if(!usa.has(a)) G.tira(id,a); })).catch(()=>{}); return p; }
export async function fecha(){ para(); await salvaJa(); E.p=null; E.sel=null; }
const LISTA={ator:'elenco',objeto:'objetos',evento:'eventos',plano:'planos',fala:'falas',legenda:'legendas',nota:'notas'};
export const acha=s=>{ if(!s||!E.p) return null; if(s.tipo==='chave'){ const a=E.p.elenco.find(a=>a.id===s.ator); return a?.chaves.find(k=>k.id===s.id)||null; } return E.p[LISTA[s.tipo]]?.find(o=>o.id===s.id)||null; };
export const sel=s=>{ E.sel=s; E.alca=null; E.sujo=true; avisa('sel'); };
export function tira(s=E.sel){ if(!s) return; if(s.tipo==='chave'){ const a=E.p.elenco.find(a=>a.id===s.ator); if(a.chaves.length<2) return recado('O personagem precisa de pelo menos um quadro.'); a.chaves=a.chaves.filter(k=>k.id!==s.id); } else { const l=LISTA[s.tipo]; E.p[l]=E.p[l].filter(o=>o.id!==s.id); if(s.tipo==='ator') for(const f of E.p.falas) if(f.ator===s.id) f.ator=null; if(s.tipo==='fala') E.p.legendas=E.p.legendas.filter(x=>x.fala!==s.id); if(s.tipo==='objeto') for(const e of E.p.eventos) if(e.alvo===s.id) e.alvo=null; } sel(null); mudou({quem:true}); }
// ------- tocar a cena
let rel=null,ate=0,ped=0; export const aoFim={f:null};
export async function toca(de=E.t,{ate:a=null,menos=null}={}){ const p=E.p,n=++ped; const f=fim(p); if(a===null&&de>=f-.05) de=0; E.t=de; await E.midia.espera(p); const r=await S.toca(p,de,{menos}); if(n!==ped){ return null; } rel=r; ate=a??f; E.tocando=true; avisa('toca'); return r; }
export function para(){ ped++; if(!E.tocando&&!rel) return; S.para(); rel=null; if(E.tocando){ E.tocando=false; avisa('toca'); } }
export function relogio(){ if(!rel) return; E.t=rel(); E.sujo=true; if(E.t>=ate){ E.t=ate; const f=aoFim.f; para(); avisa('tempo'); f?.(); return; } avisa('tempo'); }
export const vai=(t,{solta=true}={})=>{ if(solta&&E.tocando) para(); E.t=Math.max(0,Math.round(t*100)/100); E.sujo=true; avisa('tempo'); };
