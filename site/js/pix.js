// Pix "copia e cola" (BR Code). Tudo e feito no aparelho da pessoa; nada sai daqui.
(function(r){'use strict';
const crc=s=>{ let c=0xFFFF; for(let i=0;i<s.length;i++){ c^=s.charCodeAt(i)<<8; for(let b=0;b<8;b++) c=(c&0x8000?(c<<1)^0x1021:c<<1)&0xFFFF; } return c.toString(16).toUpperCase().padStart(4,'0'); };
const campo=(id,v)=>{ v=String(v); if(v.length>99) throw new Error('campo '+id+' passou de 99 letras'); return id+String(v.length).padStart(2,'0')+v; };
const limpo=(t,n)=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 .\-]/g,'').replace(/\s+/g,' ').trim().slice(0,n).trim();
const fecha=s=>{ s+='6304'; return s+crc(s); };
function le(cod){ const l=[]; let i=0; while(i<cod.length){ const id=cod.slice(i,i+2),n=Number(cod.slice(i+2,i+4)); if(!/^\d\d$/.test(id)||!/^\d\d$/.test(cod.slice(i+2,i+4))||i+4+n>cod.length) return null; l.push([id,cod.slice(i+4,i+4+n)]); i+=4+n; } return l; }
function valido(cod){ if(typeof cod!=='string'||!/^[\x20-\x7e]{40,512}$/.test(cod)) return false; const l=le(cod); if(!l||l[0][0]!=='00'||l[l.length-1][0]!=='63') return false; if(!l.some(([id,v])=>+id>=26&&+id<=51&&/^0014br\.gov\.bcb\.pix/i.test(v))) return false; return crc(cod.slice(0,-4))===cod.slice(-4).toUpperCase(); }
const dinheiro=v=>{ v=Math.round(Number(v)*100); if(!(v>0)||v>99999999) throw new Error('valor'); return (v/100).toFixed(2); };
function gera({chave,nome,cidade,valor,txid='***'}){ chave=String(chave||'').trim(); nome=limpo(nome||'',25); cidade=limpo(cidade||'',15); if(!chave||chave.length>77||!nome||!cidade) return ''; return fecha(campo('00','01')+campo('26',campo('00','br.gov.bcb.pix')+campo('01',chave))+campo('52','0000')+campo('53','986')+(valor?campo('54',dinheiro(valor)):'')+campo('58','BR')+campo('59',nome)+campo('60',cidade)+campo('62',campo('05',txid))); }
// troca so o valor de um codigo pronto e refaz a conferencia
function comValor(cod,valor){ const l=le(cod).filter(([id])=>id!=='63'&&id!=='54'); if(valor){ let p=l.findIndex(([id])=>+id>54); l.splice(p<0?l.length:p,0,['54',dinheiro(valor)]); } return fecha(l.map(([a,b])=>campo(a,b)).join('')); }
// do config.js para um codigo que funciona, ou vazio
function monta(c){ if(!c) return ''; const pronto=String(c.codigo||'').trim(); if(pronto) return valido(pronto)?pronto:''; const g=gera(c); return g&&valido(g)?g:''; }
r.PIX={crc,le,valido,gera,comValor,monta};
})(typeof window==='undefined'?module.exports:window);
