/* ============================================================
 *  VÔLEI BLOOP — Ajudantes e time do treinador (robôs). Só números; usa os MESMOS comandos da criança
 *  (andar, apertar, pular), então segue as mesmas regras e a mesma física.
 *  Nível 0..1: tempo de reação, velocidade, pontaria, força e chance de errar.
 * ============================================================ */
import { DT, FORM, type Match, type PIn, type Pl, type ServeKind, type Team } from './match';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** quem do time chega primeiro (a criança tem preferência na bola dela) */
function pickOwner(m: Match, team: Team): number {
  const F = m.flight;
  if (!F.n) return -1;
  const attack = m.lastTeam === team && m.touches === 2 && m.iAtk >= 0;
  const i = attack ? m.iAtk : m.lastTeam === team && m.iSet >= 0 ? m.iSet : m.iBump >= 0 ? m.iBump : F.n - 1;
  const x = F.px[i];
  const z = F.pz[i];
  let best = -1;
  let bs = 1e9;
  for (const p of m.teams[team]) {
    if (!m.canTouch(p)) continue;
    let d = Math.hypot(x - p.x, z - p.z);
    if (p.def.ctl !== 'bot') d = d * 0.72 - 0.35;
    if (p.diveT >= 0) d += 3;
    // no levantamento o de trás não atropela o da frente
    if (attack && !m.isFront(p)) d += 1.6;
    if (d < bs) {
      bs = d;
      best = p.i;
    }
  }
  return best;
}

function go(p: Pl, inp: PIn, x: number, z: number, k = 1): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.07) {
    const s = Math.min(1, d / 0.28) * k;
    inp.mx = (dx / d) * s;
    inp.mz = (dz / d) * s;
  }
  return d;
}

/** ponto da quadra adversária mais longe dos defensores */
function openSpot(m: Match, p: Pl): [number, number] {
  const opp = m.teams[p.team === 0 ? 1 : 0];
  // time fraco joga perto de quem está do outro lado (dá para defender)
  if (m.rnd() < 0.9 - p.def.lvl * 1.5) {
    const o = opp[Math.floor(m.rnd() * opp.length)];
    return [clamp(o.x * p.side + (m.rnd() - 0.5) * 2.2, -3.8, 3.8), clamp(-o.z * p.side + (m.rnd() - 0.6) * 2, 2.8, 8)];
  }
  let bx = 0;
  let bd = 6;
  let bs = -1;
  const n = 2 + Math.round(p.def.lvl * 7);
  for (let i = 0; i < n; i++) {
    const x = (m.rnd() * 2 - 1) * 3.6;
    const d = 3.2 + m.rnd() * 5;
    let near = 9;
    for (const o of opp) near = Math.min(near, Math.hypot(o.x - x * p.side, o.z + d * p.side));
    if (near > bs) {
      bs = near;
      bx = x;
      bd = d;
    }
  }
  return [bx, bd];
}

export function botThink(m: Match, p: Pl, inp: PIn): void {
  const L = p.def.lvl;
  const M = p.mem;
  M.react += DT;
  inp.ax = p.ax;
  inp.ad = p.ad;
  const s = p.side;
  if (m.phase === 'serve' && m.held === p.i) return serve(m, p, inp);
  if (m.phase === 'serve' && m.server() === p) return serve(m, p, inp);
  if (m.phase !== 'rally') {
    if (m.phase === 'pre' || m.phase === 'serve') {
      let [x, d] = m.slot(p);
      if (m.srvTeam !== p.team && m.teams[p.team].length >= 3) d += 0.4;
      if (m.held !== p.i) go(p, inp, x * s, d * s, 0.75);
      void (x = 0);
    }
    return;
  }
  const F = m.flight;
  const team = p.team;
  if (m.owner[team] < 0 || !m.canTouch(m.pl[m.owner[team]])) m.owner[team] = pickOwner(m, team);
  // tempo de reação depois de cada toque
  const delay = lerp(0.42, 0.06, L) * (m.lastTeam === team ? 0.6 : 1);
  if (M.react < delay) return home(m, p, inp, 0.4);
  const toUs = F.lz * s > -0.1 || (m.iBump >= 0 && F.pz[m.iBump] * s > 0);
  let owner = m.owner[team];
  // a criança é a dona, mas está longe demais para chegar: o Ajudante cobre
  if (owner >= 0 && owner !== p.i && m.pl[owner].def.ctl !== 'bot' && toUs) {
    const h = m.pl[owner];
    const i = m.iBump >= 0 ? m.iBump : F.n - 1;
    const t = m.eta(i);
    const dh = Math.hypot(F.px[i] - h.x, F.pz[i] - h.z);
    const dm = Math.hypot(F.px[i] - p.x, F.pz[i] - p.z);
    if (t < 0.75 && dh > 1.7 && dm < dh && m.canTouch(p)) owner = p.i;
  }
  if (owner === p.i && toUs && m.canTouch(p)) return play(m, p, inp);
  // ---- sem a bola ----
  const oppBall = m.lastTeam !== team;
  if (oppBall && m.isFront(p) && m.teams[team].length >= 2) {
    // bloqueio: o adversário vai cortar perto da rede?
    const at = m.iAtk;
    if (at >= 0 && m.touches === 2 && F.pz[at] * s < 0 && F.pz[at] * s > -2.6) {
      const t = m.eta(at);
      const near = m.teams[team].filter((q) => q !== p && m.isFront(q)).every((q) => Math.abs(q.x - F.px[at]) >= Math.abs(p.x - F.px[at]) - 0.01);
      if (near && t < 1.4) {
        go(p, inp, clamp(F.px[at] + M.miss * 0.5, -4.2, 4.2), 0.5 * s);
        if (M.jumpAt < 0) {
          M.miss = (m.rnd() - 0.5) * lerp(1.8, 0.4, L);
          M.jumpAt = m.rnd() < lerp(0.15, 0.85, L) ? 1 : 0;
        }
        if (t < 0.24 && t > -0.1 && M.jumpAt === 1 && !p.air) {
          inp.block = true;
          M.jumpAt = 2;
        }
        return;
      }
    } else M.jumpAt = -1;
  } else M.jumpAt = -1;
  if (!oppBall && m.touches >= 1 && m.canTouch(p) && m.isFront(p)) {
    // abre para receber o levantamento
    const [x] = m.slot(p);
    go(p, inp, clamp(x, -3, 3) * s, 3.1 * s, 0.9);
    return;
  }
  home(m, p, inp, 0.85);
}

function home(m: Match, p: Pl, inp: PIn, k: number): void {
  const n = m.teams[p.team].length;
  const s = p.side;
  let [x, d] = m.slot(p);
  if (n <= 2 && m.lastTeam !== p.team) {
    // time pequeno: espera no meio da área de cada um
    [x, d] = n === 1 ? [0, 5.4] : FORM[2][(p.role - m.rot[p.team] + 8) % 2];
    x += clamp(m.ball.x * s * 0.2, -0.7, 0.7);
  }
  go(p, inp, x * s, d * s, k);
}

/** é a minha bola */
function play(m: Match, p: Pl, inp: PIn): void {
  const F = m.flight;
  const L = p.def.lvl;
  const s = p.side;
  const M = p.mem;
  const cnt = m.lastTeam === p.team ? m.touches : 0;
  const spd = lerp(0.78, 1, L);
  // ---- cortada ----
  if (cnt === 2 && M.next !== m.seq) {
    M.next = m.seq;
    [M.tx, M.tz] = openSpot(m, p);
    M.miss = m.rnd();
    // nível baixo muitas vezes só passa a bola por cima, sem cortar
    M.free = m.rnd() < 0.75 - L * 1.5 ? 1 : 0;
  }
  const spot = cnt === 2 && !M.free ? m.attackSpot(p) : null;
  if (spot && spot.z * s < 4.6) {
    const up = (p.b.tune.jumpV / p.b.tune.gravity) * 0.93;
    if (!p.air) {
      const d = go(p, inp, spot.x, spot.z + 0.1 * s, 1);
      if (spot.t <= up + (M.miss - 0.5) * lerp(0.1, 0.02, L) && d < 1.25) {
        p.b.vx = clamp((spot.x - p.x) / Math.max(0.15, spot.t), -4, 4);
        p.b.vz = clamp((spot.z - p.z) / Math.max(0.15, spot.t), -4, 4);
        inp.jump = true;
      }
    }
  }
  if (p.air) {
    if (p.arm !== 'spike' && cnt >= 1) {
      inp.act = true;
      inp.hold = true;
    }
    inp.hold = true;
    inp.ax = clamp(M.tx / 3.9, -1, 1);
    // largadinha de vez em quando
    inp.ad = M.miss > 0.9 && L > 0.3 ? -0.8 : clamp((M.tz - 6) / 2.6, -0.2, 0.9);
    return;
  }
  if (spot && spot.z * s < 4.6) return;
  // ---- manchete / toque ----
  const useSet = cnt >= 1 && m.iSet >= 0 && m.eta(m.iSet) > 0;
  let i = useSet ? m.iSet : m.iBump;
  if (i < 0) i = Math.max(0, F.n - 3);
  const x = F.px[i];
  const z = F.pz[i];
  // vai sair? nível alto deixa passar
  const out = Math.abs(F.lx) > 4.9 || Math.abs(F.lz) > 9.4;
  if (cnt === 0 && out && L > 0.45 && !F.bad) return home(m, p, inp, 0.3);
  // de vez em quando lê mal a bola (mais em bola rápida e rali comprido: cansa)
  if (M.read !== m.seq) {
    M.read = m.seq;
    const fast = m.lastKind === 'spike' || (m.lastKind === 'serve' && m.lastPow > 0.4) ? 0.6 + m.lastPow * 2.2 : m.lastTeam === p.team ? 0.45 : 1;
    const tired = 1 + Math.max(0, m.rally - 9) * 0.13 + Math.max(0, m.pt - 22) * 0.12;
    const bad = m.rnd() < Math.min(0.92, lerp(0.15, 0.055, L) * fast * tired);
    const a = m.rnd() * 6.283;
    const r = bad ? 1.15 + m.rnd() * 0.7 : m.rnd() * lerp(0.4, 0.1, L);
    M.ox = Math.cos(a) * r;
    M.oz = Math.sin(a) * r;
  }
  const t = m.eta(i);
  // um pouco atrás da bola, olhando para a rede
  const d = go(p, inp, clamp(x + M.ox, -8, 8), clamp(z * s + 0.18 + M.oz, 0.5, 13) * s, spd);
  if (cnt === 2) {
    inp.ax = clamp(M.tx / 3.4, -1, 1);
    inp.ad = clamp((M.tz - 6.2) / 2.2, -1, 0.7);
  } else {
    inp.ax = 0;
    inp.ad = 0;
  }
  if (t < 0.32 && t > -0.2 && p.arm === 'none' && d < 1.3) {
    if (useSet) inp.set = true;
    else inp.act = true;
  }
  // não chega andando: mergulha
  if (p.arm === 'none' && L > 0.2 && t < 0.42 && t > 0.05 && d > 1.15 && d < 3.1 && M.jumpAt !== 9) {
    if (m.rnd() < lerp(0.02, 0.2, L)) {
      M.jumpAt = 9;
      inp.dive = true;
      inp.mx = (x - p.x) / d;
      inp.mz = (z - p.z) / d;
    }
  }
}

function serve(m: Match, p: Pl, inp: PIn): void {
  const L = p.def.lvl;
  const S = m.srv;
  const M = p.mem;
  if (S.stage === 'aim' && !S.hold && m.pt < 0.1) {
    const r = m.rnd();
    const k: ServeKind = L > 0.62 ? (r < 0.5 ? 'jump' : 'over') : L > 0.3 ? (r < 0.6 ? 'over' : 'under') : r < 0.2 ? 'over' : 'under';
    m.setServe(k);
    M.tz = clamp(0.62 + (m.rnd() - 0.5) * lerp(0.62, 0.34, L), 0.12, 1);
    if (m.rnd() < 0.05) M.tz = 0.08;
    M.tx = (m.rnd() * 2 - 1) * lerp(0.4, 0.95, L);
  }
  inp.ax = M.tx;
  if (S.stage === 'aim' && m.pt > 0.7) {
    // segura até a força escolhida
    if (!S.hold || S.pow < M.tz) inp.hold = true;
  } else if (S.stage === 'toss' && p.air) {
    const h = m.ball.y - p.y;
    if (h < 2.0 + (1 - L) * 0.1) inp.act = true;
  }
}
