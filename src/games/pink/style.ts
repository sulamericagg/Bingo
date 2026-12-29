/* ============================================================
 *  BLOOP PINK — CSS (HUD estilo Minecraft mobile, tablet "site", caixa, resumo).
 * ============================================================ */
import { themed, type Theme } from './brand';
const CSS = `
.pk-root{position:absolute;inset:0;overflow:hidden;background:#1a0f18;font-family:var(--font,'Fredoka',system-ui,sans-serif);color:#3a0d2a;user-select:none;-webkit-user-select:none;
  --sb:var(--safe-bot,var(--sab,env(safe-area-inset-bottom,0px)));--sl:max(10px,var(--sal,env(safe-area-inset-left,0px)));--sr:max(10px,var(--sar,env(safe-area-inset-right,0px)));--st:var(--sat,env(safe-area-inset-top,0px));--pk:#ff5fa2;--pk2:#d63384;--ink:#3a0d2a}
.pk-root canvas.pk-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.pk-hud{position:absolute;inset:0;z-index:5;pointer-events:none}
.pk-ring{position:absolute;inset:0;z-index:28;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 50%,rgba(20,6,16,.10),rgba(20,6,16,.34))}
.pk-ring .p{position:absolute;width:18px;height:18px;margin:-9px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.35);animation:pkRing .2s ease-out}
.pk-ring .t{position:absolute;transform:translate(-50%,-50%);white-space:nowrap}
.pk-ring button{position:absolute;margin:-23px 0 0 -23px;animation:pkRing .18s cubic-bezier(.3,1.5,.5,1) backwards}
.pk-ring .n{position:absolute;transform:translate(-50%,0);text-align:center;width:max-content;font-weight:800;font-size:12px;line-height:1.1;color:#fff;background:rgba(38,14,30,.88);border-radius:9px;padding:4px 7px;pointer-events:none}
.pk-hud.rg .pk-hint,.pk-hud.rg .pk-act2,.pk-hud.rg .pk-use,.pk-hud.rg .pk-ret{visibility:hidden}
@keyframes pkRing{from{transform:scale(.3);opacity:0}}
.pk-hold{position:absolute;z-index:27;width:64px;height:64px;margin:-32px;pointer-events:none;border-radius:50%;background:conic-gradient(#fff calc(var(--k)*1turn),rgba(255,255,255,.22) 0);-webkit-mask:radial-gradient(circle,transparent 25px,#000 26px);mask:radial-gradient(circle,transparent 25px,#000 26px)}
.pk-tag{position:absolute;left:0;top:0;z-index:1;pointer-events:none;background:rgba(40,10,32,.72);color:#fff;font-weight:800;font-size:13px;line-height:1;padding:4px 8px;border-radius:10px;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;box-shadow:inset 0 0 0 2px rgba(255,255,255,.2)}
.pk-tag.lead{background:linear-gradient(#ffeaa0,#ffd34a);color:#5a3a00;box-shadow:0 2px 0 #c08a10}
.pk-tag i{font-style:normal;margin-right:3px}
.pk-lps{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.pk-lp{display:flex;align-items:center;gap:6px;min-width:0;min-height:38px;padding:4px 8px;border-radius:14px;background:#fff;color:#2a0b5c;border:3px solid #2a0b5c;box-shadow:0 3px 0 rgba(42,11,92,.5);font-weight:800;font-size:14px}
.pk-lp>i{flex:none;width:14px;height:14px;border-radius:50%;border:2px solid #2a0b5c}
.pk-lp b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pk-lp svg{flex:none}
.pk-lp.lead{background:linear-gradient(#fffbe0,#ffd34a)}
.pk-lp.free{background:rgba(255,255,255,.18);color:#fff;border:3px dashed rgba(255,255,255,.7);box-shadow:none;opacity:.85}
.pk-lp.free>i{border-color:rgba(255,255,255,.7)}
.pk-codef{display:flex;gap:8px;align-items:center;justify-content:center}
.pk-codef input{font-family:inherit;font-weight:800;font-size:22px;letter-spacing:4px;text-align:center;width:160px;height:52px;padding:0 8px;border-radius:14px;border:3px solid #2a0b5c;background:#fff;color:#2a0b5c}
.pk-hud button,.pk-hud .pk-pe{pointer-events:auto}
.pk-hud button{font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:none;border:0;cursor:pointer}
/* rosa esmaltado no lugar do couro do kit */
.pk-root.h3-root{--h3-a:#ffd6e8;--h3-b:#f2649f;--h3-c:#a3275f;--h3-ink:#fff}
.pk-root.h3-root .tc-joy .tc-knob{background:radial-gradient(circle at 34% 26%,#fff 0 6%,#ffc2dc 18%,#ff5fa2 52%,#a3275f 100%)}
.pk-hud button.h3-b{font-size:12px}
.pk-top{position:absolute;top:calc(var(--st) + 7px);left:calc(var(--sl) + 4px);right:calc(var(--sr) + 4px);display:flex;align-items:center;gap:12px;height:46px}
.pk-hud .pk-top>*{flex:none}
.pk-hud .pk-top>.pk-sp{flex:1}
.pk-hud .pk-cap{height:44px;border-radius:22px;gap:9px;cursor:pointer;pointer-events:auto;font-size:16px;background:linear-gradient(rgba(150,50,98,.94),rgba(84,20,58,.94));transition:transform .07s}
.pk-hud .pk-cap:active,.pk-hud .pk-cap.tc-pressed{transform:translateY(2px);filter:brightness(1.12)}
.pk-cap svg{flex:none}
.pk-cap i,.pk-cap em{font-style:normal}
.pk-cap .i{display:flex}
.pk-cap .money{color:#ffe89a}
.pk-cap .money.bump{animation:pkBump .4s}
.pk-cap .till{display:flex;align-items:center;gap:2px;font-size:13px;color:#fff;opacity:.9}
@keyframes pkBump{40%{transform:scale(1.18)}}
.pk-cap .season{font-size:11px;background:#ff5fa2;border-radius:8px;padding:2px 7px;margin-left:6px;text-shadow:none}
.pk-cap .pk-lvl{position:relative}
.pk-cap .xp{width:34px;height:8px;border-radius:4px;background:rgba(0,0,0,.4);overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.5)}
.pk-cap .xp u{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(#fff0a0,#ffc02a);transition:width .4s}
.pk-right{display:flex;align-items:center;gap:11px}
.pk-hud .pk-right .camview-btn{width:46px;height:46px;border-radius:50%;background:radial-gradient(circle at 34% 20%,rgba(255,255,255,.42),rgba(255,255,255,0) 38%),linear-gradient(160deg,var(--h3-a),var(--h3-b) 48%,var(--h3-c));box-shadow:inset 0 0 0 2px rgba(255,255,255,.2),inset 0 -5px 8px rgba(0,0,0,.3),0 0 0 2.5px #16100b,0 0 0 4px rgba(226,214,196,.5),0 6px 0 2px #0e0a07}
/* plaquinha da porta: tábua pendurada por um cordão */
.pk-hud .pk-open{position:relative;height:38px;min-width:86px;margin-top:9px;border-radius:9px;padding:0 13px;display:flex;align-items:center;justify-content:center;font:800 15px/1 var(--font,'Fredoka',system-ui,sans-serif);color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.35);
  background:linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,0) 45%),linear-gradient(#4fd39a,#1f8f5e);box-shadow:inset 0 0 0 3px rgba(255,255,255,.85),0 0 0 2.5px #16100b,0 5px 0 1px #0e4a30,0 9px 10px rgba(0,0,0,.35);transition:transform .07s}
.pk-hud .pk-open.closed{background:linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,0) 45%),linear-gradient(#ff7a66,#c0281c);box-shadow:inset 0 0 0 3px rgba(255,255,255,.85),0 0 0 2.5px #16100b,0 5px 0 1px #6a140c,0 9px 10px rgba(0,0,0,.35)}
.pk-open>i{position:absolute;left:50%;top:-13px;width:30px;height:30px;margin-left:-15px;transform:rotate(45deg);border:2.5px solid #16100b;border-right-color:transparent;border-bottom-color:transparent;border-radius:4px 0 0 0;clip-path:polygon(0 0,100% 0,0 100%);z-index:-1}
.pk-hud .pk-open:active,.pk-hud .pk-open.tc-pressed{transform:translateY(4px);filter:brightness(1.12)}
.pk-open.pulse{animation:pkPulse 1.2s infinite}
@keyframes pkPulse{50%{transform:scale(1.08);filter:brightness(1.15)}}
@media (max-width:780px){.pk-cap .season{display:none}.pk-hud .pk-cap{font-size:15px}}
@media (max-width:600px){.pk-cap .till,.pk-cap .xp{display:none}.pk-top{gap:8px}.pk-hud .pk-cap{font-size:13px;gap:6px;padding-right:9px}.pk-cap svg{width:22px;height:22px}.pk-hud .pk-open{min-width:0;padding:0 9px;font-size:13px}}
.pk-goal{position:absolute;top:calc(var(--st) + 64px);left:calc(var(--sl) + 60px);max-width:min(52vw,330px);background:rgba(255,255,255,.93);border-radius:14px;padding:6px 10px;display:flex;flex-direction:column;gap:3px;font-size:13px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.25);transition:transform .35s,opacity .35s,top .25s;transform-origin:top left}
.pk-hud.ban .pk-goal{top:calc(var(--st) + 108px)}
.pk-goal.mini{transform:scale(.0);opacity:0}
.pk-goal .row{display:flex;align-items:center;gap:6px}
.pk-goal .row.done{opacity:.55;text-decoration:line-through}
.pk-goal .row b{margin-left:auto;font-size:12px;color:#b03a74}
.pk-goal .tut{color:#d63384;font-size:14px}
.pk-ret{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2.5px solid rgba(255,255,255,.9);box-shadow:0 0 0 1.5px rgba(0,0,0,.35);transition:transform .15s}
.pk-ret.on{transform:scale(1.5);border-color:#ffd34a}
/* nome do que está na mira: em cima da barra de itens, longe do centro */
.pk-hud .pk-hint{position:absolute;left:50%;bottom:calc(var(--sb) + 74px);transform:translateX(-50%);height:32px;font-size:14px;max-width:56vw;background:linear-gradient(rgba(110,34,74,.86),rgba(60,14,42,.86))}
.pk-hud .pk-hint:empty{display:none}
.pk-bot{position:absolute;left:50%;bottom:calc(var(--sb) + 8px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center}
.pk-meters{position:absolute;right:calc(100% + 14px);bottom:6px;display:flex;gap:12px}
.pk-meters .h3-m{pointer-events:auto;touch-action:none;border:0;padding:0;cursor:pointer}
.pk-meters .h3-m::after{content:"";position:absolute;left:50%;top:50%;width:48px;height:48px;transform:translate(-50%,-50%);border-radius:50%}
.pk-meters .h3-m:active{filter:brightness(1.25)}
.pk-undo{position:absolute;left:50%;top:calc(var(--st) + 66px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;border:0;border-radius:16px;padding:7px 14px 9px 10px;min-height:46px;background:rgba(38,14,30,.92);color:#fff;pointer-events:auto;touch-action:none;cursor:pointer;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.35);text-align:left;font-family:inherit;z-index:9}
.pk-undo span{display:flex;flex-direction:column}.pk-undo b{font-size:15px;line-height:1.1}.pk-undo small{font-size:11px;font-weight:700;opacity:.85}
.pk-undo i{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#ffd34a;transform-origin:0 0;animation:pkUndo 9s linear forwards}
@keyframes pkUndo{to{transform:scaleX(0)}}
.pk-mcard{position:absolute;left:50%;bottom:calc(var(--sb) + 92px);transform:translateX(-50%);width:min(300px,70vw);display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:14px;background:rgba(38,14,30,.92);color:#fff;pointer-events:auto;text-align:left;box-shadow:0 6px 18px rgba(0,0,0,.35);z-index:8;animation:pkRing .16s ease-out}
.pk-mcard[hidden]{display:none}
.pk-mcard>div{flex:1;min-width:0}
.pk-mcard b{display:flex;justify-content:space-between;font-size:14px}
.pk-mcard i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin:5px 0;overflow:hidden}
.pk-mcard u{display:block;height:100%;border-radius:3px}
.pk-mcard p{margin:0;font-size:12px;line-height:1.3;font-weight:600;opacity:.92}
.pk-hot{display:flex;gap:5px;padding:5px;border-radius:16px;background:linear-gradient(rgba(150,50,98,.9),rgba(84,20,58,.9));box-shadow:inset 0 2px 1px rgba(255,255,255,.22),0 0 0 2.5px #16100b,0 0 0 4px rgba(226,214,196,.42),0 6px 9px rgba(0,0,0,.35)}
.pk-slot{width:50px;height:50px;border-radius:11px;background:rgba(40,8,28,.42);display:flex;align-items:center;justify-content:center;position:relative;box-shadow:inset 0 3px 5px rgba(0,0,0,.4),inset 0 -1px 0 rgba(255,255,255,.2)}
.pk-slot.sel{background:linear-gradient(#fff,#ffd3e6);box-shadow:inset 0 0 0 3px #ffd23a,0 0 0 2px #16100b,0 0 10px #ffd23a}
.pk-slot small{position:absolute;right:-3px;bottom:-3px;min-width:18px;height:18px;box-sizing:border-box;padding:0 4px;border-radius:9px;background:#ffcf2e;color:#2e1a04;box-shadow:0 0 0 2px #16100b;font:800 12px/18px var(--font,inherit);text-align:center}
.pk-hud .pk-btn{position:absolute}
.pk-btn small{position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);max-width:104px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 8px;border-radius:9px;background:#3a0d2a;box-shadow:0 0 0 2px rgba(255,255,255,.75);font:800 12px/1 var(--font,'Fredoka',system-ui,sans-serif);color:#fff}
.pk-use{right:calc(var(--sr) + 14px);bottom:calc(var(--sb) + 72px);transition:opacity .15s,transform .07s}
.pk-hud .pk-use.off{opacity:.32}
.pk-run{right:calc(var(--sr) + 28px + 88px*var(--s,1));bottom:calc(var(--sb) + 24px)}
.pk-drop{right:calc(var(--sr) + 34px + 88px*var(--s,1));bottom:calc(var(--sb) + 44px + 60px*var(--s,1))}
.pk-line.pk-loan{background:linear-gradient(#fff6cf,#ffe59a);box-shadow:inset 0 0 0 2px #f2b83a}
.pk-act2{right:calc(var(--sr) + 28px);bottom:calc(var(--sb) + 92px + 88px*var(--s,1))}
.pk-rot{right:calc(var(--sr) + 34px + 88px*var(--s,1));bottom:calc(var(--sb) + 44px + 60px*var(--s,1))}
.pk-cancel{right:calc(var(--sr) + 28px + 88px*var(--s,1));bottom:calc(var(--sb) + 24px)}
.pk-hud [hidden]{display:none!important}
.pk-work{display:block;height:9px;margin-top:5px;border-radius:6px;background:rgba(0,0,0,.12);overflow:hidden}.pk-work i{display:block;height:100%;border-radius:6px;background:linear-gradient(#7fdc6a,#2fa35a)}
/* EM PÉ: a barra de itens fica embaixo, sozinha; os botões sobem uma fileira */
@media (max-aspect-ratio:3/4){
.pk-use{bottom:calc(var(--sb) + 150px)}
.pk-run,.pk-cancel{right:calc(var(--sr) + 14px);bottom:calc(var(--sb) + 76px)}
.pk-drop,.pk-rot{right:calc(var(--sr) + 118px);bottom:calc(var(--sb) + 160px)}
.pk-act2{bottom:calc(var(--sb) + 256px)}
.pk-hud .pk-hint{bottom:calc(var(--sb) + 330px)}
.pk-meters{right:auto;left:50%;transform:translateX(-50%);bottom:calc(100% + 8px)}
}
/* 7 dígitos na conta não empurram a plaquinha para fora */
@media (max-width:600px){.pk-top{flex-wrap:wrap;height:auto;row-gap:12px}.pk-top .pk-sp{display:none}.pk-hud .pk-cap{flex:1;min-width:0}.pk-right{width:100%;justify-content:flex-end}.pk-hud .pk-banner{top:calc(var(--st) + 116px)}.pk-goal{top:calc(var(--st) + 138px)}.pk-hud.ban .pk-goal{top:calc(var(--st) + 166px)}}
.pk-hud.modal .pk-btn,.pk-hud.modal .pk-bot,.pk-hud.modal .pk-ret,.pk-hud.modal .pk-hint,.pk-hud.modal .pk-goal{visibility:hidden}
.pk-bubbles{position:absolute;inset:0;overflow:hidden}
.pk-bub{position:absolute;transform:translate(-50%,-100%);background:#fff;border-radius:14px;padding:3px 8px 3px 4px;display:flex;align-items:center;gap:4px;font-weight:700;font-size:13px;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,.25);animation:pkPop .25s;max-width:42vw;overflow:hidden;text-overflow:ellipsis}
.pk-bub:after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-top-color:#fff;border-bottom:0}
.pk-bub.bad{background:#ffe0e8}
.pk-bub.bad:after{border-top-color:#ffe0e8}
.pk-bub.good{background:#e4ffe9}
.pk-bub.good:after{border-top-color:#e4ffe9}
@keyframes pkPop{from{transform:translate(-50%,-80%) scale(.4);opacity:0}}
.pk-float{position:absolute;transform:translate(-50%,-100%);font-weight:900;font-size:18px;color:#ffd34a;text-shadow:0 2px 0 #7a4a00,0 0 6px rgba(0,0,0,.5);animation:pkFloat 1.1s forwards;pointer-events:none;white-space:nowrap}
@keyframes pkFloat{to{transform:translate(-50%,-260%);opacity:0}}
/* aviso: plaquinha pequena no topo, some sozinha; nunca no meio da tela */
.pk-hud .pk-banner{position:absolute;left:50%;top:calc(var(--st) + 62px);transform:translate(-50%,-14px) scale(.92);opacity:0;height:auto;min-height:38px;max-width:min(78vw,520px);white-space:normal;text-align:left;line-height:1.15;padding:5px 14px 5px 6px;transition:transform .25s,opacity .25s;pointer-events:none;z-index:6;background:linear-gradient(rgba(150,50,98,.95),rgba(84,20,58,.95))}
.pk-hud .pk-banner svg{flex:none}
.pk-hud .pk-banner.on{transform:translate(-50%,0) scale(1);opacity:1}
.pk-combo{position:absolute;right:calc(var(--sr) + 8px);top:calc(var(--st) + 68px);background:linear-gradient(#fff6a0,#ffb84a);border-radius:14px;padding:3px 10px 3px 4px;font-weight:900;font-size:18px;display:flex;align-items:center;gap:2px;box-shadow:0 3px 0 #b07a10;transition:transform .2s}
.pk-combo.bump{transform:scale(1.25)}
.pk-fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .6s}
.pk-fade.on{opacity:1}
.pk-flash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle,rgba(255,255,255,0) 40%,rgba(255,95,162,.55));opacity:0;transition:opacity .3s}
.pk-flash.on{opacity:1;transition:none}

/* painéis (tablet, caixa, resumo, pausa) */
.pk-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(30,8,24,.45);pointer-events:auto;animation:pkFade .2s}
@keyframes pkFade{from{opacity:0}}
.pk-card{background:#fff;border-radius:22px;padding:14px 16px;max-width:min(94vw,640px);max-height:calc(100% - 20px - var(--sb));overflow:auto;box-shadow:0 10px 30px rgba(0,0,0,.35);text-align:center}
.pk-card h2{margin:2px 0 8px;font-size:22px;display:flex;align-items:center;justify-content:center;gap:8px;color:#b03a74}
.pk-row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px}
.pk-b{border:0;border-radius:16px;padding:10px 16px;font:800 16px/1 var(--font,inherit);display:inline-flex;align-items:center;gap:6px;color:#fff;background:#ff5fa2;box-shadow:0 4px 0 #b03a74;cursor:pointer;touch-action:manipulation}
.pk-b:active{transform:translateY(3px);box-shadow:0 1px 0 #b03a74}
.pk-b.g{background:#3ac48a;box-shadow:0 4px 0 #1f7a52}
.pk-b.w{background:#fff;color:#b03a74;box-shadow:0 4px 0 #e0b0c8,inset 0 0 0 2px #ffc6de}
.pk-b.o{background:#ff8a3a;box-shadow:0 4px 0 #a04a10}
.pk-b[disabled]{filter:grayscale(1);opacity:.5}
.pk-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin:6px 0}
.pk-stat{background:#fff3f8;border-radius:12px;padding:6px;display:flex;align-items:center;gap:6px;font-weight:700;font-size:14px;text-align:left}
.pk-stat b{font-size:17px;display:block}

/* TABLET */
/* loja de móveis: duas colunas que rolam + painel fixo com o móvel em 3D */
.pk-main.loja{overflow:hidden;padding:0;display:flex}
.pk-loja{flex:1;display:flex;min-width:0;min-height:0}
.pk-loja .lst{flex:1;min-width:0;overflow-y:auto;padding:8px;-webkit-overflow-scrolling:touch}
.pk-loja .g2{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.pk-loja .fi{border:0;background:#fff;border-radius:14px;padding:5px 5px 7px;box-shadow:0 1px 4px rgba(60,20,45,.14);display:flex;flex-direction:column;align-items:stretch;gap:2px;position:relative;cursor:pointer;font-family:inherit;color:inherit;min-width:0}
.pk-loja .fi.on{box-shadow:0 0 0 3px var(--kff5fa2),0 2px 8px rgba(60,20,45,.2)}
.pk-loja .fi .im{height:88px;border-radius:10px;background:linear-gradient(#f8f1f5,#ece0e7);display:flex;align-items:center;justify-content:center;overflow:hidden}
.pk-loja .fi img{height:86px;width:auto}
.pk-loja .fi img[data-th]{visibility:hidden}
.pk-loja .fi .tx{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0}
.pk-loja .fi b{font-size:13px;line-height:1.15;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pk-loja .fi .pr{display:flex;align-items:center;gap:3px;font-size:13px;font-weight:800;color:var(--kd63384)}
.pk-loja .fi .tg{position:absolute;right:8px;top:8px;font-style:normal;font-size:12px;font-weight:800;background:#fff;color:#5a4a54;border-radius:8px;padding:2px 7px;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.pk-loja .fi .tg.lk{background:#5a5560;color:#fff}.pk-loja .fi.lock img{filter:saturate(.35);opacity:.75}
.pk-loja .vit{flex:none;width:min(42%,330px);display:flex;flex-direction:column;gap:6px;padding:8px;background:#fff;box-shadow:-2px 0 8px rgba(60,20,45,.1);box-sizing:border-box}
.pk-loja .v3{flex:1;min-height:0;position:relative;border-radius:14px;overflow:hidden;background:#f3e9ee}
.pk-loja .pk-vit{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.pk-loja .ex,.pk-loja .zm button{border:0;width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,.86);box-shadow:0 1px 4px rgba(60,20,45,.25);display:flex;align-items:center;justify-content:center;padding:0;font:800 24px/1 var(--font,inherit);color:#5a4a54;cursor:pointer}
.pk-loja .ex{position:absolute;left:6px;top:6px}.pk-loja .bk{position:absolute;left:10px;top:10px;min-height:44px}
.pk-loja .zm{position:absolute;right:6px;top:6px;display:flex;flex-direction:column;gap:6px}
.pk-loja .inf{flex:none;text-align:left}.pk-loja .inf b{font-size:16px;display:block;line-height:1.15}
.pk-loja .inf span{display:flex;flex-wrap:wrap;gap:3px 10px;font-size:12px;font-weight:700;color:#7a6a74}.pk-loja .inf i{font-style:normal;display:inline-flex;align-items:center;gap:3px}
.pk-loja .buy{flex:none;width:100%;justify-content:center;min-height:46px;font-size:16px;white-space:nowrap}
.pk-loja.full .lst{display:none}.pk-loja.full .vit{width:100%;position:relative}
.pk-ov.vfull .pk-nav,.pk-ov.vfull .pk-url{display:none}
.pk-loja.full .inf{position:absolute;left:20px;bottom:18px;background:rgba(255,255,255,.88);border-radius:12px;padding:6px 12px}
.pk-loja.full .buy{position:absolute;right:20px;bottom:18px;width:auto;padding:0 22px}
@media (max-aspect-ratio:1/1){.pk-loja{flex-direction:column}.pk-loja .vit{width:100%;height:46%;order:-1;box-shadow:0 2px 8px rgba(60,20,45,.12)}.pk-loja.full .vit{height:100%}}
.pk-tab{width:min(96vw,980px);height:calc(100% - 14px - var(--sb));max-height:560px;margin-bottom:var(--sb);background:#1c1820;border-radius:26px;padding:12px;box-shadow:0 14px 40px rgba(0,0,0,.5),inset 0 0 0 2px #3a3440;display:flex;animation:pkTabIn .3s cubic-bezier(.2,1.3,.4,1);position:relative}
@keyframes pkTabIn{from{transform:translateY(40px) scale(.92) rotateX(12deg);opacity:0}}
.pk-tab:before{content:'';position:absolute;left:5px;top:50%;width:5px;height:5px;margin-top:-2px;border-radius:50%;background:#444}
.pk-scr{flex:1;border-radius:16px;overflow:hidden;background:#fff7fb;display:flex;flex-direction:column;position:relative}
.pk-url{height:34px;flex:none;background:#f1e8ee;display:flex;align-items:center;gap:6px;padding:0 8px;font-size:13px;font-weight:700;color:#7a5a6a}
.pk-url .bar{flex:1;height:24px;border-radius:12px;background:#fff;display:flex;align-items:center;padding:0 10px;gap:6px;overflow:hidden;white-space:nowrap}
.pk-url .lock{color:#3ac48a}
.pk-url button{width:30px;height:30px;border-radius:50%;border:0;background:#fff;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}
.pk-site{flex:1;display:flex;min-height:0}
.pk-nav{width:84px;flex:none;background:linear-gradient(#ff8cc0,#ff5fa2);display:flex;flex-direction:column;gap:2px;padding:6px 4px;overflow-y:auto;scrollbar-width:none}
.pk-nav::-webkit-scrollbar{display:none}
.pk-nav button{border:0;background:transparent;border-radius:12px;padding:4px 2px;display:flex;flex-direction:column;align-items:center;gap:1px;font:700 11px/1.1 var(--font,inherit);color:#fff;cursor:pointer;position:relative}
.pk-nav button.on{background:#fff;color:#d63384;box-shadow:0 2px 6px rgba(0,0,0,.15)}
.pk-nav button i{position:absolute;top:2px;right:8px;background:#ffd34a;color:#5a3a00;border-radius:8px;font-style:normal;font-size:10px;padding:0 4px}
.pk-main{flex:1;overflow-y:auto;padding:8px 10px 12px;position:relative;-webkit-overflow-scrolling:touch}
.pk-hero{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.pk-hero canvas{height:34px;width:auto}
.pk-hero .bal{margin-left:auto;font-weight:800;background:#fff3c8;border-radius:12px;padding:4px 10px;display:flex;align-items:center;gap:4px}
.pk-filters{display:flex;gap:4px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.pk-filters::-webkit-scrollbar{display:none}
.pk-filters button{border:0;border-radius:14px;padding:4px 8px;background:#fff;box-shadow:inset 0 0 0 2px #ffd3e6;font:700 12px var(--font,inherit);display:flex;align-items:center;gap:3px;color:#7a2a50;white-space:nowrap;cursor:pointer;flex:none}
.pk-filters button.on{background:#ff5fa2;color:#fff;box-shadow:none}
.pk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:7px;margin-top:4px}
.pk-it{background:#fff;border-radius:14px;padding:6px;box-shadow:0 2px 6px rgba(160,40,100,.12),inset 0 0 0 1.5px #ffe0ee;display:flex;flex-direction:column;align-items:center;gap:2px;text-align:center;position:relative;font-size:12px;font-weight:700;cursor:pointer}
.pk-it canvas{width:72px;height:60px}
.pk-it .nm{font-size:12px;line-height:1.1;min-height:26px;display:flex;align-items:center}
.pk-it .pr{font-weight:800;color:#d63384;font-size:13px;display:flex;align-items:center;gap:2px}
.pk-it .tg{position:absolute;top:4px;left:4px;font-size:10px;background:#ffd34a;border-radius:6px;padding:1px 4px;color:#5a3a00}
.pk-it .tg.hot{background:#ff5fa2;color:#fff}
.pk-it.lock>*{filter:grayscale(.9);opacity:.5}
.pk-it.lock:after{content:attr(data-lv);position:absolute;right:5px;top:5px;padding:3px 7px;font-size:13px;line-height:1;color:#fff;background:#5a5560;border-radius:9px}
.pk-it.owned{box-shadow:inset 0 0 0 3px #3ac48a}
.pk-it .qty{display:flex;align-items:center;gap:4px;margin-top:2px}
.pk-it .qty button{width:30px;height:30px;border-radius:50%;border:0;background:#ffe0ee;font:800 18px/1 var(--font,inherit);color:#d63384;cursor:pointer}
.pk-it .qty span{min-width:22px;font-size:15px}
.pk-cartbar{position:sticky;bottom:-12px;margin:8px -10px -12px;padding:8px 10px;background:rgba(255,247,251,.96);display:flex;align-items:center;gap:8px;box-shadow:0 -4px 10px rgba(160,40,100,.12);font-weight:800}
.pk-cartbar .pk-b{margin-left:auto}
.pk-sw{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin:6px 0}
.pk-sw button{width:44px;height:44px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.2);cursor:pointer}
.pk-sw button.on{outline:3px solid #ff5fa2}
.pk-sec{font-weight:800;font-size:15px;color:#b03a74;margin:10px 0 4px;display:flex;align-items:center;gap:6px;text-align:left}
.pk-line{display:flex;align-items:center;gap:6px;background:#fff;border-radius:12px;padding:5px 8px;margin:4px 0;font-weight:700;font-size:13px;box-shadow:inset 0 0 0 1.5px #ffe0ee}
.pk-line .grow{flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pk-line input[type=range]{width:110px;accent-color:#ff5fa2}
.pk-line .pk-b{padding:6px 10px;font-size:13px}
.pk-chart{width:100%;height:150px;background:#fff;border-radius:12px;box-shadow:inset 0 0 0 1.5px #ffe0ee}
.pk-load{position:absolute;inset:0;background:#fff7fb;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-weight:800;color:#b03a74;z-index:3}
.pk-load .spin{width:44px;height:44px;border-radius:50%;border:5px solid #ffd3e6;border-top-color:#ff5fa2;animation:pkSpin .7s linear infinite}
@keyframes pkSpin{to{transform:rotate(360deg)}}
.pk-load .bar{width:180px;height:10px;border-radius:5px;background:#ffd3e6;overflow:hidden}
.pk-load .bar b{display:block;height:100%;width:0;background:#ff5fa2;transition:width .2s}
.pk-bo{position:absolute;inset:0;background:#fff;z-index:4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;text-align:center;font-weight:800;color:#7a2a50}
.pk-bo .big{font-size:42px;font-weight:900;color:#ff5fa2;letter-spacing:2px}
.pk-tclose{position:absolute;top:-6px;right:-6px;width:44px;height:44px;border-radius:50%;border:0;background:#fff;box-shadow:0 3px 0 #b03a74,0 4px 10px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:5}

/* CAIXA (checkout) */
.pk-ck{position:absolute;inset:0;color:#fff;z-index:15;pointer-events:none}
.pk-ck>*{pointer-events:auto}
.pk-hud.ck .pk-top,.pk-hud.ck .pk-goal,.pk-hud.ck .pk-bot,.pk-hud.ck .pk-btn,.pk-hud.ck .pk-hint,.pk-hud.ck .pk-ret,.pk-hud.ck .pk-mcard{visibility:hidden}
.pk-ck .cpan{position:absolute;left:50%;bottom:calc(var(--sb) + 8px);transform:translateX(-50%);width:min(94vw,640px);box-sizing:border-box;display:flex;flex-direction:column;gap:6px;background:rgba(14,17,21,.78);border-radius:16px;padding:7px}
.pk-ck .tap{position:absolute;inset:0;cursor:pointer;touch-action:manipulation}
.pk-ck .tap .go{position:absolute;left:36%;top:62%;animation:pkPulse .9s infinite;filter:drop-shadow(0 3px 4px rgba(0,0,0,.5))}
.pk-ck .hd{position:fixed;z-index:2;right:var(--sr);top:calc(var(--st) + 8px);background:rgba(12,16,20,.72);border-radius:26px;padding:4px 4px 4px 14px}
.pk-ck .hd small{font-size:15px;font-weight:800;opacity:.85}
.pk-ck .pos2{position:absolute;inset:0;touch-action:none;pointer-events:none}
.pk-ck .pos2 .goal{position:absolute;left:calc(50% + 96px);bottom:calc(var(--sb) + 16px)}
.pk-ck .pos2 .arr{position:absolute;left:var(--ax,50%);top:var(--ay,50%);transform:translate(-50%,-50%) rotate(var(--ar,0rad));filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));animation:pkArr .8s ease-in-out infinite alternate}
@keyframes pkArr{to{opacity:.35}}
.pk-ck .mv{position:absolute;left:var(--hx,40%);top:var(--hy,50%);width:120px;height:120px;margin:-60px;display:flex;align-items:center;justify-content:center;cursor:grab;touch-action:none;pointer-events:auto;z-index:2}
.pk-ck .mv>*{opacity:0}.pk-ck .mv.on>*,.pk-ck .mv.bk>*{opacity:1}.pk-ck .mv.on{cursor:grabbing;filter:drop-shadow(0 10px 8px rgba(0,0,0,.4))}
.pk-ck .ccard{width:112px;height:70px;border-radius:9px;background:linear-gradient(125deg,#4f8fe0,#1c3f86 60%,#122a60);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 4px 8px rgba(0,0,0,.45);position:relative}
.pk-ck .ccard i{position:absolute;left:12px;top:22px;width:20px;height:15px;border-radius:3px;background:linear-gradient(120deg,#f6e2a0,#c79a3a)}
.pk-ck .ccard u{position:absolute;left:12px;right:30px;bottom:12px;height:7px;border-radius:2px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.75) 0 14px,transparent 14px 20px)}
.pk-ck .ccard.old{background:linear-gradient(125deg,#b98a52,#7c5426 60%,#5a3a18)}.pk-ck .ccard.old i{left:0;right:0;top:9px;width:auto;height:14px;border-radius:0;background:#17120d}
.pk-ck .phone{width:62px;height:112px;border-radius:12px;background:#15181d;box-shadow:inset 0 0 0 3px #3a414b,0 4px 8px rgba(0,0,0,.45);position:relative;display:flex;align-items:center;justify-content:center}
.pk-ck .phone i{position:absolute;inset:7px;border-radius:7px;background:linear-gradient(#e9fffb,#a9efe4)}.pk-ck .phone b{position:relative;border:2px dashed #14806f;border-radius:8px;padding:8px;display:flex}
.pk-ck .mach{position:relative}.pk-ck .swipe .mach .slot{position:absolute;right:-12px;top:8px;bottom:8px;width:12px;border-radius:0 6px 6px 0;background:linear-gradient(90deg,#08090c 45%,#3a3a46 46%)}
@keyframes pkUp{from{transform:translate(-50%,40px);opacity:0}}
.pk-ck .hd{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px}
.pk-ck .hd .tot{font-size:20px;color:#7dff9a}
.pk-ck i.bill,.pk-ck i.cn{font-style:normal;display:inline-flex;align-items:center;justify-content:center;font:800 12px var(--font,inherit);flex:none}
/* cédula: moldura, trama fina e medalhão com o valor; moeda: borda serrilhada, dois metais e brilho */
.pk-ck i.bill{--a:#d6f5c0;--b:#7cc45e;--d:#2c6a1c;width:58px;height:31px;border-radius:4px;color:var(--d);font-size:14px;text-shadow:0 1px 0 rgba(255,255,255,.7);
  background:radial-gradient(ellipse 15px 11px at 50% 50%,rgba(255,255,255,.92) 0 88%,rgba(255,255,255,0) 100%),repeating-linear-gradient(58deg,rgba(255,255,255,.34) 0 1px,transparent 1px 4px),repeating-linear-gradient(-58deg,rgba(0,0,0,.07) 0 1px,transparent 1px 4px),linear-gradient(135deg,var(--a),var(--b));
  box-shadow:inset 0 0 0 1.5px var(--d),inset 0 0 0 3.5px rgba(255,255,255,.55),0 2px 3px rgba(0,0,0,.35)}
.pk-ck i.b200{--a:#cbe6ff;--b:#6aa6e4;--d:#1c4a86}.pk-ck i.b500{--a:#ecd6ff;--b:#ab7fd6;--d:#56298a}.pk-ck i.b1000{--a:#ffd4d0;--b:#e6807a;--d:#8a2420}
.pk-ck i.b2000{--a:#fff3b4;--b:#e6c042;--d:#7a5600}.pk-ck i.b5000{--a:#ffdfb8;--b:#ea9a42;--d:#8a4a08}.pk-ck i.b10000{--a:#bff0ff;--b:#36a6d6;--d:#0c567a}
.pk-ck i.cn{--a:#fff6c4;--b:#f0c040;--c:#a8740c;width:34px;height:34px;border-radius:50%;color:#5a3a00;font-size:11px;text-shadow:0 1px 0 rgba(255,255,255,.6);
  background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.95) 0 6%,rgba(255,255,255,0) 26%),radial-gradient(circle,var(--b) 0 56%,rgba(0,0,0,.28) 57% 61%,transparent 62%),repeating-conic-gradient(var(--c) 0 5deg,var(--a) 5deg 10deg);
  box-shadow:0 0 0 1px var(--c),0 3px 0 var(--c),0 5px 5px rgba(0,0,0,.35)}
.pk-ck i.c10,.pk-ck i.c25{--a:#fff;--b:#e2a878;--c:#8a4f2a;width:29px;height:29px;font-size:10px;color:#4a2408}
.pk-ck i.c50{--a:#fff;--b:#cfd6de;--c:#6d7885;width:31px;height:31px;color:#2c3642}
.pk-ck i.c100{--b:#dfe5ea}
.pk-ck .cash{display:flex;align-items:stretch;gap:8px}
.pk-ck .cl{display:flex;flex-direction:column;justify-content:center;gap:3px;font-weight:800;font-size:13px;min-width:120px}.pk-ck .cl i.bill{width:42px;height:22px;font-size:12px}.pk-ck .cl i.cn{width:22px;height:22px;font-size:9px}
.pk-ck .cl .lbl{display:flex;align-items:center;gap:4px}
.pk-ck .cl .big{font-size:20px;color:#ffd84a;margin-left:4px}
.pk-ck .rcv{display:flex;gap:3px;flex-wrap:wrap}
.pk-ck .counter{flex:1;min-height:44px;color:#3a2a1c;border-radius:12px;background:linear-gradient(#f4e8dc,#e8d4c0);box-shadow:inset 0 2px 6px rgba(0,0,0,.18);display:flex;align-items:flex-end;justify-content:space-between;padding:4px 8px;gap:6px;position:relative}
.pk-ck .counter>b{font-size:18px;align-self:center;white-space:nowrap}
.pk-ck .counter.ok{box-shadow:inset 0 0 0 3px #3ac48a}.pk-ck .counter.ok>b{color:#2fa35a}
.pk-ck .counter.bad{box-shadow:inset 0 0 0 3px #e8336f}.pk-ck .counter.bad>b{color:#e8336f}
.pk-ck .stk{display:flex;align-items:flex-end;gap:4px;flex-wrap:wrap;min-width:0}
.pk-ck .pile{position:relative;display:flex;align-items:flex-end}
.pk-ck .pile i{margin-left:calc(-44px * min(var(--k),1));transform:rotate(calc(var(--k) * 4deg - 4deg))}
.pk-ck .pile.coins{flex-direction:column-reverse}
.pk-ck .pile.coins i{margin:0 0 -27px 0;transform:none}
.pk-ck .pile.coins i:first-child{margin-bottom:0}
.pk-ck .acts{display:flex;flex-direction:row;align-items:center;gap:6px;justify-content:center}
.pk-ck .acts .pk-b{padding:7px 12px}
.pk-ck .drawer{display:flex;gap:5px;justify-content:center;align-items:center;background:linear-gradient(#55555f,#2e2e36);box-shadow:inset 0 2px 1px rgba(255,255,255,.3),0 3px 0 #17171c;border-radius:12px;padding:4px;flex-wrap:wrap}
.pk-ck .tray{border:0;border-radius:8px;background:linear-gradient(#1f1f26,#34343e);box-shadow:inset 0 4px 6px rgba(0,0,0,.6),0 1px 0 rgba(255,255,255,.18);padding:4px;position:relative;display:flex;align-items:center;justify-content:center;min-width:40px;height:44px;cursor:pointer;touch-action:manipulation}
.pk-ck .tray small{position:absolute;right:1px;bottom:-1px;font:800 10px var(--font,inherit);color:#fff;background:#d63384;border-radius:6px;padding:0 3px}
.pk-ck .tray.empty{opacity:.35}.pk-ck .tray.empty small{background:#777}
.pk-ck .nochg{padding:6px 10px;font-size:13px}
.pk-ck .mach{width:84px;height:110px;border-radius:14px;background:linear-gradient(#4a4a58,#2a2a34);display:flex;flex-direction:column;align-items:center;padding:8px 6px;gap:6px;box-shadow:0 4px 0 #15151c}
.pk-ck .mach .scr{width:72px;height:34px;border-radius:6px;background:#bfe8c8;display:flex;align-items:center;justify-content:center;font-size:12px;color:#1f3a10}
.pk-ck .mach .keys{display:grid;grid-template-columns:repeat(3,14px);gap:4px}.pk-ck .mach .keys i{width:14px;height:9px;border-radius:3px;background:#8a8aa0}
.pk-ck .mach.ok{animation:pkBump .4s}
.pk-ck .qr{width:96px;height:96px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 3px #3ec9b4;display:flex;align-items:center;justify-content:center}
.pk-ck .qr.ok{animation:pkBump .4s}
.pk-ck .pk-b.big{padding:12px 16px;font-size:16px}
.pk-note{display:flex;align-items:center;gap:6px;font-weight:700;font-size:14px;color:#7a5a6a;background:#fff3f8;border-radius:12px;padding:6px 10px}
/* painel baixo: a cena 3D continua inteira na tela (assalto) */
.pk-ov.low{background:none;align-items:flex-end;padding-bottom:calc(var(--sb) + 8px);box-sizing:border-box}
.pk-ov.low .pk-card{padding:8px 14px;border-radius:24px;overflow:visible}
.pk-mg{display:flex;flex-direction:column;gap:6px;width:min(88vw,460px)}
.pk-mg .mg-help{display:flex;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:15px;color:#7a2a4a}
.pk-mg .mg-stage{display:flex;align-items:center;gap:14px;width:100%}
.pk-mg .bars{flex:1;display:flex;flex-direction:column;gap:9px}
.pk-mg .eye{flex:none;width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#ffd9e2;box-shadow:0 0 0 5px #e8336f;transition:box-shadow .12s,background .12s}
.pk-mg.away .eye{background:#dcffe6;box-shadow:0 0 0 5px #3ac48a}
.pk-mg.away .eye svg{transform:scaleY(.18);transition:transform .12s}
.pk-mg.spray .eye{display:none}
.pk-mg .bar,.pk-mg .timer{height:18px;border-radius:9px;background:#f3d9e4;overflow:hidden;box-shadow:inset 0 2px 3px rgba(90,20,60,.25)}
.pk-mg .timer{height:9px}
.pk-mg .bar b{display:block;height:100%;width:0;background:#3ac48a;transition:width .1s}
.pk-mg .timer b{display:block;height:100%;width:100%;background:#ff8a3a}
.pk-mg .pk-mgb{touch-action:none;margin:2px 6px 8px}
.pk-office{display:flex;flex-direction:column;gap:6px;min-width:min(88vw,560px)}
.pk-office .pk-chart{width:100%;height:auto;max-height:90px;background:#fff7fb;border-radius:10px}
.pk-of-rows{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-weight:700;font-size:13px}
.pk-of-rows>div{display:flex;align-items:center;gap:5px;background:#fff3f8;border-radius:10px;padding:4px 8px}
.pk-of-rows b{margin-left:auto}
.pk-tg{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:min(90vw,560px)}
.pk-tg h2{margin:0}
.pk-tg .ask{display:flex;align-items:center;gap:8px;background:#fff3f8;border-radius:14px;padding:4px 12px;font-weight:800;font-size:15px}
.pk-tg .ask b{display:flex;align-items:center;gap:4px;color:#d63384}
.pk-tg .ask .dot{display:inline-block;width:28px;height:28px;border-radius:50%;box-shadow:inset 0 0 0 3px rgba(0,0,0,.2)}
.pk-tg{position:relative}
.pk-tg .fx{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5}
.pk-tg .pk-x{position:absolute;right:-4px;top:-4px;width:48px;height:48px;border:0;border-radius:50%;background:#fff3f8;box-shadow:0 2px 0 rgba(58,13,42,.18);cursor:pointer}
.pk-tg .nose{display:inline-flex}
.pk-tg .bottles{display:flex;gap:8px;justify-content:center;align-items:flex-end}
.pk-tg .bt{position:relative;display:grid;grid-template-columns:auto 26px;align-items:end;width:134px;padding:6px 6px 8px;border-radius:18px;cursor:pointer;background:linear-gradient(#fff,#ffeaf3);box-shadow:inset 0 0 0 2px #ffd3e4,0 3px 0 rgba(58,13,42,.12);touch-action:manipulation}
.pk-tg .bt:active{transform:translateY(2px)}
.pk-tg .bt.sprayed{box-shadow:inset 0 0 0 3px #ff8cc0,0 3px 0 rgba(58,13,42,.12)}
.pk-tg .bt.no{opacity:.55}
.pk-tg .ph{height:132px;display:flex;align-items:flex-end;justify-content:center}
.pk-tg .ph img{height:132px;width:96px;object-fit:contain;transform-origin:50% 100%}
.pk-tg .bt .nm{grid-column:1/3;font-size:13px;font-weight:800;line-height:1.1;text-align:center;min-height:29px;display:flex;align-items:center;justify-content:center}
.pk-tg .bt .fn{grid-column:1/3;text-align:center;font-weight:900;font-size:13px;color:#d63384;opacity:0;transition:opacity .3s .3s}
.pk-tg .bt.sprayed .fn{opacity:1}
.pk-tg .strip{position:relative;width:26px;height:88px;border-radius:5px 5px 3px 3px;background:linear-gradient(90deg,#fffdf8,#f3ece2);box-shadow:0 2px 4px rgba(58,13,42,.28);display:flex;align-items:flex-start;justify-content:center;padding-top:5px;margin-bottom:8px}
.pk-tg .strip::after{content:'';position:absolute;left:0;right:0;top:0;height:0;border-radius:5px 5px 0 0;background:var(--c);opacity:.32;transition:height .5s .15s}
.pk-tg .bt.sprayed .strip::after{height:46%}
.pk-tg .strip .fam{opacity:0;transform:scale(.4);transition:all .3s .25s;z-index:1}
.pk-tg .bt.sprayed .fam{opacity:1;transform:scale(1)}
.pk-tg .nwrap{display:flex;align-items:center;gap:14px}
.pk-tg .hand{width:190px;height:220px;touch-action:none}
.pk-tg .hand .nail{cursor:pointer;transition:fill .2s}
.pk-tg .pal{display:grid;grid-template-columns:repeat(4,44px);gap:8px}
.pk-tg .bot{width:44px;height:52px;border:0;border-radius:10px;background:#fff3f8;display:flex;align-items:flex-end;justify-content:center;padding:4px;cursor:pointer;touch-action:manipulation}
.pk-tg .bot i{width:24px;height:30px;border-radius:7px 7px 9px 9px;background:var(--c);box-shadow:inset 0 0 0 2px rgba(0,0,0,.2),0 -10px 0 -4px #2a2530}
.pk-tg .bot.on{box-shadow:inset 0 0 0 3px #3ac48a;background:#e4ffe9}
.pk-tg .hand .nail{stroke-width:3}
@media (max-height:400px){.pk-tg h2{font-size:18px}.pk-tg .hand{width:158px;height:183px;margin:-6px 0}.pk-tg .ph,.pk-tg .ph img{height:104px}.pk-tg .strip{height:70px}.pk-tg .bt{width:122px}.pk-tg .bt .nm{min-height:26px;font-size:12px}}
.pk-shower{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:min(86vw,380px)}
.pk-shower h2{margin:0}
.pk-shower .ask{display:flex;align-items:center;gap:6px;font-weight:800;font-size:14px}
.pk-shower .stall{position:relative;width:220px;height:200px;border-radius:16px;background:linear-gradient(#d6f0ff,#eaf8ff);overflow:hidden;touch-action:none;box-shadow:inset 0 0 0 3px #a8d8f0}
.pk-shower .stall canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
.pk-shower .foam{position:absolute;inset:0;pointer-events:none;transition:opacity .2s}
.pk-shower .foam i{position:absolute;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#f4fbff 55%,#bfe2f6);box-shadow:inset 0 0 0 1.5px rgba(120,180,220,.6);animation:pkPop .2s}
.pk-shower .water{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .2s;background:repeating-linear-gradient(100deg,rgba(120,190,255,0) 0 10px,rgba(120,190,255,.45) 10px 12px);animation:pkRain .4s linear infinite}
@keyframes pkRain{from{background-position:0 0}to{background-position:-6px 40px}}
.pk-shower .meter{width:110px;height:12px;border-radius:6px;background:#f3d9e4;overflow:hidden}
.pk-shower .meter b{display:block;height:100%;width:0;background:#8fdcff;transition:width .15s}
.pk-shower .rinse{touch-action:none}
.pk-sum{grid-template-columns:repeat(3,1fr)!important;gap:4px!important}
.pk-sum .pk-stat{padding:4px 6px!important;font-size:12px}
@media (max-height:420px){.pk-shower .stall{width:180px;height:150px}.pk-shower h2{font-size:18px}}
.pk-rv{display:flex;flex-direction:column;gap:8px;text-align:left}
.pk-rv .rv-head{display:flex;gap:10px;align-items:stretch;background:#fff;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.12);overflow:hidden}
.pk-rv .rv-photo{width:180px;height:101px;object-fit:cover;flex:none;background:#eee}
.pk-rv .rv-id{display:flex;flex-direction:column;gap:2px;padding:6px 4px;min-width:0}
.pk-rv .rv-name{font-size:17px;color:#202124;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pk-rv .rv-avg{display:flex;align-items:center;gap:2px;font-size:14px;color:#5f6368}.pk-rv .rv-avg>b{font-size:16px;color:#202124;margin-right:3px}
.pk-rv .rv-cat,.pk-rv .rv-next{display:flex;align-items:center;gap:4px;font-size:12px;color:#5f6368;font-weight:600}
.pk-rv .rv-s{display:inline-flex;filter:grayscale(1) opacity(.35)}.pk-rv .rv-s.on{filter:none}.pk-rv .rv-s.half{filter:grayscale(.5) opacity(.7)}
.pk-rv .rv-dist{display:flex;flex-direction:column;gap:2px;padding:0 6px}
.pk-rv .rv-dist>div{display:flex;align-items:center;gap:6px;font-size:11px;color:#5f6368;font-weight:700}
.pk-rv .rv-dist i{flex:1;height:7px;border-radius:4px;background:#e8eaed;overflow:hidden}.pk-rv .rv-dist b{display:block;height:100%;background:#fbbc04}
.pk-rv .rv-it{display:flex;gap:8px;padding:6px 4px;border-top:1px solid #f0e0e8}
.pk-rv .rv-it img{width:36px;height:36px;border-radius:50%;flex:none}
.pk-rv .rv-who{display:flex;gap:8px;align-items:baseline;font-size:13px;color:#202124}.pk-rv .rv-who small{color:#5f6368}
.pk-rv .rv-tx{font-size:13px;color:#3c4043;font-weight:600}
.pk-box{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:min(86vw,380px)}
.pk-box h2{margin:0}
.pk-box .ask{display:flex;align-items:center;gap:6px;font-weight:800;font-size:14px}
.pk-box .flat{position:relative;width:210px;height:170px;perspective:500px}
.pk-box .flat i{position:absolute;background:#d9a865;box-shadow:inset 0 0 0 3px #a8743a;border-radius:4px;transition:transform .35s cubic-bezier(.3,1.4,.5,1),filter .35s}
.pk-box .flat .mid{left:65px;top:45px;width:80px;height:80px;background:#c99a62}
.pk-box .flat .flap{cursor:pointer;animation:pkPulse 1.2s infinite}
.pk-box .flat .flap.t{left:65px;top:0;width:80px;height:45px;transform-origin:50% 100%}
.pk-box .flat .flap.b{left:65px;top:125px;width:80px;height:45px;transform-origin:50% 0}
.pk-box .flat .flap.l{left:20px;top:45px;width:45px;height:80px;transform-origin:100% 50%}
.pk-box .flat .flap.r{left:145px;top:45px;width:45px;height:80px;transform-origin:0 50%}
.pk-box .flat .flap.up{animation:none;filter:brightness(.82)}
.pk-box .flat .flap.t.up{transform:rotateX(-80deg)}.pk-box .flat .flap.b.up{transform:rotateX(80deg)}
.pk-box .flat .flap.l.up{transform:rotateY(80deg)}.pk-box .flat .flap.r.up{transform:rotateY(-80deg)}
.pk-box .flat.done{animation:pkBump .4s}
.pk-box .lid{position:relative;width:min(70vw,300px);height:120px;border-radius:10px;background:linear-gradient(#d9a865,#c99a62);box-shadow:inset 0 0 0 3px #a8743a;touch-action:none}
.pk-box .lid .seam{position:absolute;left:4%;right:4%;top:50%;height:3px;margin-top:-1px;background:#8a5a2a;opacity:.6}
.pk-box .lid .strip{position:absolute;left:0;top:50%;height:26px;margin-top:-13px;width:0;background:linear-gradient(rgba(240,230,200,.9),rgba(220,205,170,.9));box-shadow:0 1px 2px rgba(0,0,0,.3)}
.pk-box .lid .roll{position:absolute;left:0;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:radial-gradient(#fff 0 30%,#e8dcb8 31% 70%,#c8b890 71%);box-shadow:0 2px 4px rgba(0,0,0,.3);pointer-events:none}
.pk-box .lid .label{position:absolute;right:12%;top:12%;width:70px;height:42px;border-radius:6px;background:#fff;border:3px dashed #ff5fa2;cursor:pointer;animation:pkPulse 1s infinite}
.pk-box .lid .label.on{border-style:solid;animation:pkBump .4s;background:#fff url() center/contain no-repeat}
.pk-hud.pk-dark:before{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(10,10,30,.15) 30%,rgba(10,10,30,.6));animation:pkFlick 1.2s}
@keyframes pkFlick{0%,20%,40%{opacity:1}10%,30%{opacity:.2}}
`;
/** cores usadas em `style=` no HTML dos painéis (var(--kRRGGBB)) */
const INLINE = ['#3a0d2a', '#7a5a6a', '#b03a74', '#e8336f', '#ff5fa2', '#ffc6de', '#ffe3ef'];
/** todo rosa do CSS vira variável; cada jogo (`.pk-root[data-m=…]`) define as suas */
function themedCss(): string {
  const used = new Map<string, string>();
  const name = (c: string) => {
    const n = '--k' + c.replace(/[^0-9a-z]/gi, '').toLowerCase();
    used.set(n, c);
    return n;
  };
  const hex2 = (r: string) => (+r).toString(16).padStart(2, '0');
  const conv = (c: string, m: Theme): string => {
    const q = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(c);
    if (!q) return themed(c, m);
    const h = themed('#' + hex2(q[1]) + hex2(q[2]) + hex2(q[3]), m);
    const n = parseInt(h.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${q[4]})`;
  };
  const css = CSS.replace(/#[0-9a-fA-F]{6}\b|rgba\(\d+,\d+,\d+,[\d.]+\)/g, (c) => (conv(c, 'grocery') === c ? c : `var(${name(c)})`));
  for (const c of INLINE) name(c);
  const vars = (m: Theme) => [...used].map(([n, c]) => `${n}:${conv(c, m)}`).join(';');
  return `.pk-root{${vars('shop')}}.pk-root[data-m=grocery]{${vars('grocery')}}.pk-root[data-m=factory]{${vars('factory')}}` + css;
}
let done = false;
export function injectCss(): void {
  if (done) return;
  done = true;
  const st = document.createElement('style');
  st.id = 'pk-css';
  st.textContent = themedCss();
  document.head.appendChild(st);
}
