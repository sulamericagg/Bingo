/* VÔLEI BLOOP — CSS (HUD no estilo do app: botões grandes, contorno roxo, nada por cima da bola). */
const CSS = `
.vb-root{position:absolute;inset:0;overflow:hidden;background:#1a1238;font-family:var(--font,'Fredoka',system-ui,sans-serif);color:#2a1650;user-select:none;-webkit-user-select:none;
 --sb:var(--safe-bot,env(safe-area-inset-bottom,0px));--sl:max(10px,env(safe-area-inset-left,0px));--sr:max(10px,env(safe-area-inset-right,0px));--st:env(safe-area-inset-top,0px);--u:clamp(52px,17.5vmin,88px)}
.vb-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.vb-hud{position:absolute;inset:0;z-index:5;pointer-events:none}
.vb-hud button{font-family:inherit;border:0;cursor:pointer;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;color:inherit;padding:0}
.vb-hud [hidden]{display:none!important}
.vb-layer{position:absolute;inset:0;pointer-events:auto;touch-action:none;z-index:1}
.vb-ib{position:absolute;top:calc(var(--st) + 8px);width:46px;height:46px;border-radius:50%;background:linear-gradient(#fff,#e6dcff);box-shadow:0 3px 0 #5a3ab0,0 5px 10px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;z-index:3}
.vb-ib.p{left:var(--sl)}.vb-ib.c{right:var(--sr)}
.vb-ib:active,.vb-ib.tc-pressed{transform:translateY(2px);box-shadow:0 1px 0 #5a3ab0}
.vb-score{position:absolute;top:calc(var(--st) + 8px);left:50%;transform:translateX(-50%);display:flex;align-items:stretch;height:46px;border-radius:16px;overflow:hidden;background:#2a1650;box-shadow:0 3px 0 #150a30,0 6px 14px rgba(0,0,0,.3);color:#fff;font-weight:800;z-index:2;border:3px solid #2a1650;max-width:calc(100% - 150px)}
.vb-t{display:flex;align-items:center;gap:7px;padding:0 9px;min-width:0;background:var(--c)}
.vb-t span{font-size:13px;line-height:1;max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 2px rgba(20,8,50,.7)}
.vb-t b{font-size:25px;line-height:1;min-width:29px;text-align:center;background:#2a1650;border-radius:9px;padding:4px 2px}
.vb-t b.hit{animation:vbHit .5s}
.vb-t i{width:10px;height:10px;border-radius:50%;background:#ffd34a;border:2px solid #2a1650;opacity:0;flex:none}
.vb-t.sv i{opacity:1}
.vb-mid{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 7px;font-size:11px;line-height:1.15;gap:2px}
.vb-mid u{text-decoration:none;display:flex;gap:3px}
.vb-mid u em{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.25)}
.vb-mid u em.a{background:var(--ca)}.vb-mid u em.b{background:var(--cb)}
@keyframes vbHit{40%{transform:scale(1.4)}}
.vb-msg{position:absolute;left:50%;top:calc(var(--st) + 112px);transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:4px 14px 4px 8px;border-radius:18px;background:rgba(42,22,80,.84);color:#fff;font-weight:800;font-size:17px;white-space:nowrap;opacity:0;z-index:2;max-width:78vw}
.vb-msg.on{animation:vbMsg 1.25s both}
.vb-msg.g{background:linear-gradient(#ffe88a,#ffc22a);color:#4a2a00}
.vb-msg.b{background:rgba(200,60,80,.9)}
@keyframes vbMsg{0%{opacity:0;transform:translateX(-50%) scale(.6)}14%{opacity:1;transform:translateX(-50%) scale(1.1)}24%,78%{opacity:1;transform:translateX(-50%) scale(1)}100%{opacity:0;transform:translateX(-50%) translateY(-8px)}}
.vb-big{position:absolute;left:0;right:0;top:31%;text-align:center;z-index:3;font-family:'Lilita One',var(--font,'Fredoka'),sans-serif;font-size:clamp(34px,13vmin,72px);line-height:1;color:#fff;-webkit-text-stroke:0;text-shadow:0 4px 0 #2a1650,3px 0 0 #2a1650,-3px 0 0 #2a1650,0 -3px 0 #2a1650,0 8px 18px rgba(0,0,0,.4);opacity:0}
.vb-big.on{animation:vbBig 1.5s both}
.vb-big small{display:block;font-family:var(--font,'Fredoka'),sans-serif;font-weight:800;font-size:.34em;margin-top:.3em;text-shadow:0 2px 0 #2a1650,1.5px 0 0 #2a1650,-1.5px 0 0 #2a1650}
@keyframes vbBig{0%{opacity:0;transform:scale(1.7)}16%{opacity:1;transform:scale(.94)}24%,76%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.04)}}
/* botões de ação */
.vb-btn{position:absolute;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;border:3px solid #2a1650!important;background:var(--b);box-shadow:0 4px 0 rgba(42,22,80,.9),0 8px 14px rgba(0,0,0,.25);width:calc(var(--u)*.86);height:calc(var(--u)*.86);transition:transform .06s,opacity .15s;z-index:2}
.vb-btn svg{width:58%;height:58%;margin-top:-10%}
.vb-btn span{position:absolute;bottom:5%;left:50%;transform:translateX(-50%);font-weight:800;font-size:clamp(11px,3vmin,14px);line-height:1;color:#fff;white-space:nowrap;text-shadow:0 1.5px 0 #2a1650,1.5px 0 0 #2a1650,-1.5px 0 0 #2a1650,0 -1.5px 0 #2a1650}
.vb-btn.tc-pressed{transform:translateY(3px) scale(.95);box-shadow:0 1px 0 rgba(42,22,80,.9)}
.vb-btn.off{opacity:.5}
.vb-act{--b:linear-gradient(#5ad890,#22a860);width:calc(var(--u)*1.34);height:calc(var(--u)*1.34);right:calc(var(--sr) + 6px);bottom:calc(var(--sb) + 12px)}
.vb-act.spk{--b:linear-gradient(#ff9a5a,#f04a2a)}.vb-act.srv{--b:linear-gradient(#ffe06a,#ffae1a)}
.vb-act span{font-size:clamp(14px,4vmin,19px);bottom:9%}
.vb-act:before{content:'';position:absolute;inset:-11px;border-radius:50%;background:conic-gradient(#ffe04a calc(var(--k,0)*360deg),transparent 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 7px),#000 calc(100% - 6px));mask:radial-gradient(farthest-side,transparent calc(100% - 7px),#000 calc(100% - 6px));pointer-events:none}
.vb-act.now{animation:vbNow .34s infinite alternate}
@keyframes vbNow{to{transform:scale(1.07);filter:brightness(1.18)}}
.vb-set{--b:linear-gradient(#7ac8ff,#2f86e8);right:calc(var(--sr) + var(--u)*1.52);bottom:calc(var(--sb) + 10px)}
.vb-blk{--b:linear-gradient(#c79aff,#8a4ae8);right:calc(var(--sr) + var(--u)*1.46);bottom:calc(var(--sb) + var(--u)*1.02)}
.vb-div{--b:linear-gradient(#ffa8d0,#ee4f97);right:calc(var(--sr) + var(--u)*.62);bottom:calc(var(--sb) + var(--u)*1.56)}
.vb-jmp{--b:linear-gradient(#fff2a0,#f2b52a);right:calc(var(--sr) + var(--u)*2.46);bottom:calc(var(--sb) + var(--u)*.42);width:calc(var(--u)*.76);height:calc(var(--u)*.76)}
.vb-lefty .vb-act{right:auto;left:calc(var(--sl) + 6px)}.vb-lefty .vb-set{right:auto;left:calc(var(--sl) + var(--u)*1.52)}.vb-lefty .vb-blk{right:auto;left:calc(var(--sl) + var(--u)*1.46)}.vb-lefty .vb-div{right:auto;left:calc(var(--sl) + var(--u)*.62)}.vb-lefty .vb-jmp{right:auto;left:calc(var(--sl) + var(--u)*2.46)}
/* saque */
.vb-kinds{position:absolute;right:calc(var(--sr) + var(--u)*1.62);bottom:calc(var(--sb) + 14px);display:flex;flex-direction:column;gap:7px;z-index:2}
.vb-lefty .vb-kinds{right:auto;left:calc(var(--sl) + var(--u)*1.62)}
.vb-kinds button{display:flex;align-items:center;gap:5px;height:44px;border-radius:22px;padding:0 13px 0 7px!important;font-weight:800;font-size:14px;color:#fff;background:rgba(42,22,80,.72);border:3px solid transparent!important;white-space:nowrap}
.vb-kinds button.sel{background:linear-gradient(#ffe88a,#ffc22a);color:#4a2a00;border-color:#2a1650!important}
.vb-pow{position:absolute;left:50%;bottom:calc(var(--sb) + 16px);transform:translateX(-50%);width:min(34vw,300px);height:24px;border-radius:13px;background:#2a1650;padding:4px;z-index:2;box-shadow:0 4px 10px rgba(0,0,0,.3)}
.vb-pow>i{display:block;position:relative;height:100%;border-radius:9px;overflow:hidden;background:linear-gradient(90deg,#ff5a5a 0 13%,#ffd34a 22% 34%,#4ad07a 42% 74%,#ffd34a 80% 87%,#ff5a5a 94%)}
.vb-pow>b{position:absolute;top:-6px;bottom:-6px;width:9px;margin-left:-4px;border-radius:5px;background:#fff;border:3px solid #2a1650;left:calc(4px + var(--k,0)*(100% - 8px))}
.vb-hint{position:absolute;left:50%;top:calc(var(--st) + 62px);transform:translateX(-50%);display:flex;align-items:center;gap:7px;background:rgba(255,255,255,.95);border:3px solid #2a1650;border-radius:18px;padding:5px 14px 5px 8px;font-weight:800;font-size:15px;z-index:2;max-width:min(60vw,420px);width:max-content;line-height:1.15;box-shadow:0 3px 0 rgba(42,22,80,.6)}
.vb-hint svg{flex:none}
.vb-chip{position:absolute;left:50%;bottom:calc(var(--sb) + 14px);transform:translateX(-50%);display:flex;align-items:center;gap:6px;height:46px;border-radius:24px;padding:0 16px 0 9px!important;background:linear-gradient(#fff,#e6dcff);box-shadow:0 3px 0 #5a3ab0;font-weight:800;font-size:16px;z-index:4;animation:vbPop .25s}
.vb-skip{position:absolute;right:var(--sr);bottom:calc(var(--sb) + 12px);display:flex;align-items:center;gap:6px;height:48px;border-radius:24px;padding:0 18px!important;background:linear-gradient(#fff,#e6dcff);box-shadow:0 3px 0 #5a3ab0;font-weight:800;font-size:16px;z-index:4}
.vb-rep{position:absolute;left:calc(var(--sl) + 4px);bottom:calc(7% + 10px);z-index:4;display:flex;align-items:center;gap:7px;font-weight:800;color:#fff;font-size:18px;text-shadow:0 2px 3px #000;animation:vbBlink 1s infinite}
@keyframes vbBlink{50%{opacity:.55}}
@keyframes vbPop{0%{transform:translateX(-50%) scale(.5)}}
.vb-replay .vb-btn,.vb-replay .vb-kinds,.vb-replay .vb-pow,.vb-replay .vb-hint,.vb-replay .vb-msg,.vb-modal .vb-btn,.vb-modal .vb-kinds,.vb-modal .vb-pow,.vb-modal .vb-hint,.vb-modal .vb-chip{visibility:hidden}
.vb-hud.vb-replay:before,.vb-hud.vb-replay:after{content:'';position:absolute;left:0;right:0;height:7%;background:#0c0620}
.vb-hud.vb-replay:before{top:0}.vb-hud.vb-replay:after{bottom:0;z-index:1}
.vb-replay .vb-ib,.vb-replay .vb-score{visibility:hidden}
.vb-tag{position:absolute;left:0;top:0;font-weight:800;font-size:12px;color:#fff;background:rgba(42,22,80,.7);border-radius:9px;padding:2px 7px;white-space:nowrap;z-index:1}
/* painéis */
.vb-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(20,8,48,.5);pointer-events:auto;animation:vbFade .2s}
@keyframes vbFade{0%{opacity:0}}
.vb-card{background:linear-gradient(#fff,#f3edff);border:4px solid #2a1650;border-radius:26px;box-shadow:0 7px 0 #2a1650;padding:14px 18px 16px;max-width:min(94vw,720px);max-height:calc(100% - 24px);overflow:auto;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;-webkit-overflow-scrolling:touch}
.vb-card h2{margin:0;display:flex;align-items:center;gap:8px;justify-content:center;font-family:'Lilita One',var(--font,'Fredoka'),sans-serif;font-weight:400;font-size:27px;color:#2a1650}
.vb-card>.vb-row:last-child{position:sticky;bottom:-16px;padding:6px 0 8px;margin-bottom:-8px;width:100%;background:linear-gradient(transparent,#f3edff 30%);z-index:2}
.vb-row{display:flex;flex-wrap:wrap;gap:9px;justify-content:center;align-items:center}
.vb-b{display:flex;align-items:center;justify-content:center;gap:7px;min-height:52px;border-radius:18px;padding:0 17px!important;font-family:inherit;font-weight:800;font-size:17px;border:3px solid #2a1650!important;cursor:pointer;color:#2a1650;background:linear-gradient(#fff,#e6dcff);box-shadow:0 4px 0 #2a1650}
.vb-b:active{transform:translateY(3px);box-shadow:0 1px 0 #2a1650}
.vb-b.g{background:linear-gradient(#8af0a8,#3ac468)}.vb-b.y{background:linear-gradient(#ffe88a,#ffc22a)}.vb-b.o{background:linear-gradient(#ffc0a0,#ff7a5a)}
.vb-b[disabled]{opacity:.45;pointer-events:none}
.vb-res{display:flex;align-items:center;gap:14px;font-family:'Lilita One',var(--font,'Fredoka'),sans-serif;font-size:46px;line-height:1}
.vb-res span{font-family:var(--font,'Fredoka'),sans-serif;font-weight:800;font-size:15px;display:block;margin-top:5px}
.vb-res div{min-width:104px}
.vb-stats{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.vb-stat{display:flex;align-items:center;gap:5px;background:#fff;border:3px solid #2a1650;border-radius:15px;padding:3px 11px 3px 5px;font-weight:800;font-size:15px}
.vb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:9px;width:min(84vw,640px)}
.vb-it{position:relative;border:3px solid #2a1650!important;border-radius:18px;background:#fff;padding:5px 4px 6px!important;font-family:inherit;font-weight:800;font-size:13px;color:#2a1650;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;min-height:92px}
.vb-it canvas{width:66px;height:66px}
.vb-it.sel{background:linear-gradient(#fff3b8,#ffd34a);box-shadow:0 0 0 3px #ffc22a}
.vb-it.lk canvas{filter:saturate(.75) opacity(.75)}
.vb-it em{font-style:normal;display:flex;align-items:center;gap:2px}
.vb-tb{border-collapse:separate;border-spacing:0 3px;font-weight:800;font-size:14px;width:min(84vw,560px)}
.vb-tb th{font-size:12px;opacity:.7;padding:0 8px}
.vb-tb td{background:#fff;padding:2px 9px;border-top:2.5px solid #2a1650;border-bottom:2.5px solid #2a1650}
.vb-tb td:first-child{border-left:2.5px solid #2a1650;border-radius:12px 0 0 12px}.vb-tb td:last-child{border-right:2.5px solid #2a1650;border-radius:0 12px 12px 0}
.vb-tb td.n{text-align:left}.vb-tb td.n i{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #2a1650;margin-right:6px;vertical-align:-2px}
.vb-tb tr.me td{background:#ffe88a}.vb-tb tr.up td:first-child{background:#a8f0b8}
.vb-ld{position:absolute;inset:0;z-index:30;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;background:linear-gradient(#5ab8ff,#2a6ae0);color:#fff;font-weight:800;font-size:19px}
.vb-ld i{width:74px;height:74px;animation:vbBounce .55s infinite alternate cubic-bezier(.3,.1,.7,1)}
.vb-ld u{width:200px;height:11px;border-radius:6px;background:rgba(255,255,255,.3);overflow:hidden}
.vb-ld u b{display:block;height:100%;width:0;background:#ffd34a;transition:width .2s}
@keyframes vbBounce{0%{transform:translateY(12px) scaleY(.92)}to{transform:translateY(-20px)}}
@media (max-height:380px){.vb-card h2{font-size:22px}.vb-card{gap:7px;padding:9px 14px 11px}.vb-res{font-size:36px}.vb-b{min-height:46px;font-size:15px}}
@media (prefers-reduced-motion:reduce){.vb-act.now{animation:none;filter:brightness(1.2)}.vb-big.on,.vb-msg.on{animation-duration:1.4s}}
`;
export function injectCss(): void {
  if (document.getElementById('vb-css')) return;
  const s = document.createElement('style');
  s.id = 'vb-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}
