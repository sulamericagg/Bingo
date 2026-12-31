/* ============================================================
 *  OURO TRUCK — ACAMPAMENTO AO LADO DA CARRETA. A pé, em terceira pessoa: abre a caixa-cozinha, tira o banquinho do vão dele,
 *  escolhe onde pôr (contorno verde ou vermelho no chão), senta de verdade, levanta e guarda de volta no mesmo vão.
 *  O que está onde mora em acampaE.ts; aqui é só corpo, objeto e animação. `aviso` recebe cada ação feita (para o comboio).
 * ============================================================ */
import * as THREE from 'three';
import { ASSENTO, banquinho, LISTRAS, MODELOS, pratoFeito, CAIXA, pendura, vaoBanco } from '../../../3d/vehicle/kit/cozinha';
import type { Ponto } from './pontos';
import type { HandP, Metrics, Pose, V3 } from '../../../3d/people';
import { sfx } from '../../../3d/common/sfx';
import { t } from '../../../i18n';
import type { Drive } from '../drive';
import { aplica, vazio, type Acampamento, type Acao, type Estoque } from './acampaE';
import { acoInox, garfo } from './comida';
import { gente } from './elenco';
import { LANCHE } from './energia';
import { ss, type Pe } from './pe';

export interface Botao {
  id: string;
  ic: 'pegar' | 'sentar' | 'por' | 'abrir' | 'servir' | 'comer';
  rot: string;
  sub?: string;
  /** aparece apagado: ali não pode */
  nao?: boolean;
}
type Passos = Generator<void, void, number>;
const VERDE = 0x3fe07a, VERMELHO = 0xff4a3a;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0);
const longeDe = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const giroDe = (de: THREE.Vector3, para: THREE.Vector3): number => Math.atan2(para.x - de.x, para.z - de.z);
/** banquinho na mão, no referencial de quem carrega: alça ao lado da coxa direita */
const CARGA_Y = 0.045;

export class Acampa {
  e: Acampamento = vazio();
  /** número do banquinho na mão, ou −1 */
  mao = -1;
  sentado = -1;
  aviso: ((a: Acao) => void) | null = null;
  /** cobra o prato; falso = sem dinheiro */
  paga: () => boolean = () => true;
  preco = 0;
  /** engoliu uma garfada (fração do prato) */
  engoliu: ((f: number) => void) | null = null;
  /** prato na mão esquerda: quanto ainda tem de comida, ou −1 sem prato */
  resto = -1;
  private prato = pratoFeito();
  private talher = garfo(acoInox());
  /** 0 na tampa da caixa … 1 na mão */
  private pk = 0;
  private pDe = new THREE.Vector3();
  private pEm = new THREE.Vector3();
  private gP = new THREE.Vector3();
  private gF = new THREE.Vector3(0, 0, 1);
  private come = 0;
  private base: THREE.Group;
  private liso: THREE.Object3D | null;
  private bancos: THREE.Group[] = [];
  private fantasma: THREE.Group;
  private tinta = new THREE.MeshBasicMaterial({ color: VERDE, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  private anel: THREE.Mesh;
  private cena: Passos | null = null;
  private onde = new THREE.Vector3();
  private rumo = 0;
  private pode = false;
  /** alça segurada: no mundo, eixo, e quanto a mão já está nela */
  private pega = { p: new THREE.Vector3(), t: new THREE.Vector3(1, 0, 0), w: 0, corpo: false };
  /** quanto já sentou e quanto o corpo recuou para o assento */
  private s = 0;
  private tampa: { o: THREE.Object3D; b: THREE.Box3 };
  private mix!: Awaited<ReturnType<typeof gente>>['mix'];

  static async abre(d: Drive, pe: Pe, est: Estoque): Promise<Acampa | null> {
    const c = d.carreta, b = d.rig.coupled ? pendura(c.body, d.haul, false) : null;
    if (!b) return null;
    const a = new Acampa(d, pe, b, est);
    a.mix = (await gente()).mix;
    return a;
  }
  private constructor(private d: Drive, private pe: Pe, base: THREE.Group, readonly est: Estoque) {
    this.base = base;
    base.traverse((o) => (o.castShadow = o.receiveShadow = true));
    this.liso = d.carreta.body.getObjectByName('cozinha-longe') ?? null;
    if (this.liso) this.liso.visible = false;
    for (let i = 0; i < this.e.bancos.length; i++) {
      const g = banquinho(est.modelo, est.cor);
      g.traverse((o) => (o.castShadow = o.receiveShadow = true));
      this.bancos.push(g);
      g.visible = est.bancos[i] > 0;
      this.casa(i);
    }
    this.fantasma = banquinho(est.modelo, est.cor);
    this.fantasma.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) (m.material = this.tinta), (m.renderOrder = 5);
    });
    this.fantasma.visible = false;
    this.anel = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.33, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: VERDE, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    this.anel.visible = false;
    for (const o of [this.prato, this.talher]) {
      o.visible = false;
      o.traverse((q) => (q.castShadow = q.receiveShadow = true));
    }
    d.scene.add(this.fantasma, this.anel, this.prato, this.talher);
    this.tampa = { o: base, b: new THREE.Box3(new THREE.Vector3(CAIXA.x, -CAIXA.y - 0.02, -CAIXA.z / 2), new THREE.Vector3(CAIXA.x + CAIXA.tampa, -CAIXA.y + 0.02, CAIXA.z / 2)) };
    pe.toque = () => {
      const b = this.botoes()[0];
      if (b && b.id === 'por') void this.usa('por');
    };
  }
  /* ---------------- lugares ---------------- */
  /** ponto do referencial da caixa no chão do pátio */
  private chao(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.base.localToWorld(out.set(x, 0, z));
    out.y = this.pe.chao(out.x, out.z);
    return out;
  }
  private casa(i: number): void {
    const g = this.bancos[i];
    this.base.add(g);
    vaoBanco(i, g.position);
    g.rotation.set(0, 0, 0);
    (g.userData.abre as (k: number) => void)(0);
  }
  /** para onde a pessoa mira: a câmera aponta por cima do ombro */
  private mira(p: THREE.Vector3, r: number): number {
    const { pos, mirada } = this.pe, l = longeDe(pos, p);
    if (l > r) return 9;
    const a = giroDe(pos, p) - mirada;
    // bem perto o ângulo conta menos: o objeto está quase embaixo da pessoa
    return l * 0.4 + Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * Math.min(1, l / 0.9);
  }
  private get frenteCaixa(): THREE.Vector3 {
    return this.chao(CAIXA.x + 0.5, 0.1);
  }
  /** meio da caixa e da grade, para mirar */
  private get meioCaixa(): THREE.Vector3 {
    return this.chao(CAIXA.x - 0.1, 0.1);
  }
  private get meioGrade(): THREE.Vector3 {
    return this.chao(CAIXA.x - 0.1, vaoBanco(2.5).z);
  }
  /** o que os botões grandes oferecem agora (até três) */
  /** o que dá para usar no acampamento, para as bolinhas (pontos.ts) */
  pontos(): Ponto[] {
    if (this.cena || this.sentado >= 0 || this.mao >= 0) return [];
    const l: Ponto[] = [{ id: 'caixa', nome: t('ouro.a.cozinha', 'Caixa-cozinha'), p: this.meioCaixa.clone(), alto: 0.35, r: 2.1 }];
    this.e.bancos.forEach((b, i) => b && !b[3] && l.push({ id: `b${i}`, nome: t('ouro.a.cadeira', 'Cadeira'), p: this.bancos[i].position.clone(), alto: 0.75, r: 1.9 }));
    return l;
  }
  botoes(): Botao[] {
    if (this.cena || this.pe.estado !== 'pe') return [];
    if (this.sentado >= 0) {
      const l: Botao = { id: 'levanta', ic: 'sentar', rot: t('ouro.a.levantar', 'Levantar') };
      return this.resto > 0.95 ? [{ id: 'come', ic: 'comer', rot: t('ouro.p.comer', 'Comer') }, l] : [l];
    }
    const g = this.mira(this.meioGrade, 2.1);
    if (this.mao >= 0) return g < 1.15 ? [{ id: 'guarda', ic: 'pegar', rot: t('ouro.a.guardar', 'Guardar') }] : [{ id: 'por', ic: 'por', rot: t('ouro.a.por', 'Pôr aqui'), nao: !this.pode }];
    let qual = '', menor = 1.75;
    const vota = (id: string, n: number): void => void (n < menor && ((menor = n), (qual = id)));
    vota('caixa', this.mira(this.meioCaixa, 2.4));
    if (this.livre >= 0) vota('grade', g);
    this.e.bancos.forEach((b, i) => b && !b[3] && vota(`b${i}`, this.mira(this.bancos[i].position, 2.2)));
    if (qual === 'caixa') {
      const m: Botao = { id: this.e.aberta ? 'fecha' : 'abre', ic: 'abrir', rot: this.e.aberta ? t('ouro.a.fechar', 'Fechar') : t('ouro.a.abrir', 'Abrir') };
      if (!this.e.aberta) return [m];
      if (this.resto >= 0) return [{ id: 'devolve', ic: 'servir', rot: t('ouro.a.guardar', 'Guardar') }, m];
      const l: Botao = { id: 'lanche', ic: 'comer', rot: t('ouro.a.lanche', 'Lanche'), sub: `R$ ${LANCHE}` };
      return this.est.pratos > 0 ? [{ id: 'serve', ic: 'servir', rot: t('ouro.a.prato', 'Prato'), sub: `R$ ${this.preco}` }, l, m] : [l, m];
    }
    if (qual === 'grade') {
      const m = this.est.modelo ?? 0, l: Botao[] = [{ id: 'pega', ic: 'pegar', rot: t('ouro.a.banquinho', 'Banquinho') }];
      // troca só com todos guardados: o jogo inteiro é igual
      if (this.e.bancos.some((b) => b)) return l;
      l.push({ id: 'modelo', ic: 'sentar', rot: t('ouro.a.modelo', 'Modelo'), sub: [t('ouro.a.ripa', 'Ripa'), t('ouro.a.estofado', 'Estofado'), t('ouro.a.cadeira', 'Cadeira')][m] });
      if (m) l.push({ id: 'cor', ic: 'servir', rot: t('ouro.a.cor', 'Cor'), sub: `${(this.est.cor ?? 0) + 1}/${LISTRAS.length}` });
      return l;
    }
    if (qual) return [{ id: `s${qual.slice(1)}`, ic: 'sentar', rot: t('ouro.a.sentar', 'Sentar') }, { id: `t${qual.slice(1)}`, ic: 'pegar', rot: t('ouro.a.pegar', 'Pegar') }];
    return [];
  }
  /** primeiro banquinho ainda na grade, ou −1 */
  private get livre(): number {
    return this.e.bancos.findIndex((b, i) => !b && this.est.bancos[i] > 0 && i !== this.mao);
  }
  /** alguma coisa na mão ou no meio de um gesto: não sobe no caminhão agora */
  get ocupado(): boolean {
    return !!this.cena || this.mao >= 0 || this.sentado >= 0;
  }
  private faz(a: Acao): boolean {
    const n = aplica(this.e, a);
    if (!n) return false;
    this.e = n;
    this.aviso?.(a);
    return true;
  }
  usa(id: string): void {
    if (this.cena) return;
    if (id === 'modelo' || id === 'cor') return this.troca(id);
    if (id === 'abre' || id === 'fecha') this.cena = this.mexeTampa(id === 'abre');
    else if (id === 'pega') this.cena = this.tira(this.livre);
    else if (id === 'por' && this.pode) this.cena = this.poe();
    else if (id === 'guarda') this.cena = this.guarda();
    else if (id === 'serve' && this.paga()) this.cena = this.serve(true);
    else if (id === 'devolve') this.cena = this.serve(false);
    else if (id === 'levanta') this.cena = this.levanta();
    else if (/^t\d$/.test(id)) this.cena = this.recolhe(+id[1]);
    else if (/^s\d$/.test(id)) this.cena = this.senta(+id[1]);
    if (this.cena) this.pe.ator.over ??= this.corpo;
  }
  /** amostra armada no chão, ao lado da grade, enquanto escolhe */
  private amostra: THREE.Group | null = null;
  private amostraT = 0;
  private troca(o: 'modelo' | 'cor'): void {
    const E = this.est;
    if (o === 'modelo') E.modelo = ((E.modelo ?? 0) + 1) % MODELOS;
    else E.cor = ((E.cor ?? 0) + 1) % LISTRAS.length;
    const fora = (g: THREE.Object3D | null): void => {
      g?.removeFromParent();
      g?.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    };
    const faz = (): THREE.Group => {
      const g = banquinho(E.modelo, E.cor);
      g.traverse((q) => (q.castShadow = q.receiveShadow = true));
      return g;
    };
    this.bancos.forEach((g, i) => {
      const v = g.visible;
      fora(g);
      this.bancos[i] = faz();
      this.bancos[i].visible = v;
      this.casa(i);
    });
    fora(this.fantasma);
    this.fantasma = faz();
    this.fantasma.traverse((q) => {
      const m = q as THREE.Mesh;
      if (m.isMesh) (m.material = this.tinta), (m.renderOrder = 5);
    });
    this.fantasma.visible = false;
    fora(this.amostra);
    const a = (this.amostra = faz()), v = vaoBanco(2.5);
    // arma onde não tem ninguém: nunca nas pernas de quem escolhe
    for (const z of [-0.1, -1, 0.9]) {
      this.chao(CAIXA.x + 0.42, v.z + z, a.position);
      if (longeDe(this.pe.pos, a.position) > 0.8) break;
    }
    a.rotation.y = giroDe(a.position, this.pe.pos);
    (a.userData.abre as (k: number) => void)(1);
    this.amostraT = 5;
    this.d.scene.add(this.fantasma, a);
    sfx.click();
  }
  /* ---------------- gestos ---------------- */
  private *tempo(T: number, f: (k: number) => void): Passos {
    for (let s = 0; s < T; ) {
      s += yield;
      f(ss(0, 1, Math.min(1, s / T)));
    }
  }
  private *vai(pts: THREE.Vector3[], yaw: number): Passos {
    this.pe.guia = { pts, yaw };
    while (this.pe.guia) yield;
  }
  private alca(g: THREE.Group): void {
    g.updateWorldMatrix(true, false);
    g.localToWorld(this.pega.p.copy(g.userData.alca as THREE.Vector3));
    this.pega.t.set(1, 0, 0).transformDirection(g.matrixWorld);
  }
  private *mexeTampa(abrir: boolean): Passos {
    const { pe, base } = this, abre = base.userData.abre as (k: number) => void;
    const perto = this.chao(CAIXA.x + 0.46, 0.12), fora = this.chao(CAIXA.x + 1.0, 0.12), olha = giroDe(fora, perto);
    if (!abrir) this.solta();
    yield* this.vai([abrir ? perto : fora], olha);
    const T = base.getObjectByName('tampa')!;
    const segue = (): void => {
      T.updateWorldMatrix(true, false);
      T.localToWorld(this.pega.p.set(CAIXA.tampa - 0.012, -0.012, 0.02));
      this.pega.t.set(0, 0, 1).transformDirection(T.matrixWorld);
    };
    this.pega.corpo = false;
    yield* this.tempo(0.4, (k) => (segue(), (this.pega.w = k)));
    sfx.click();
    yield* this.tempo(1, (k) => {
      abre(abrir ? k : 1 - k);
      pe.pos.lerpVectors(abrir ? perto : fora, abrir ? fora : perto, k);
      segue();
    });
    sfx.thunk();
    this.faz({ a: abrir ? 'abre' : 'fecha' });
    if (abrir) pe.caixas.push(this.tampa);
    yield* this.tempo(0.35, (k) => (this.pega.w = 1 - k));
  }
  /** pega o prato feito na tampa da caixa com a mão esquerda, ou põe de volta */
  private *serve(pega: boolean): Passos {
    const p = this.chao(CAIXA.x + CAIXA.tampa + 0.36, 0.28);
    if (!pega) this.come = 0;
    yield* this.vai([p], giroDe(p, this.chao(0, 0.28)));
    this.base.localToWorld(this.pDe.set(CAIXA.x + CAIXA.tampa - 0.2, -CAIXA.y + 0.002, 0.16));
    if (pega) this.enche(1);
    this.prato.visible = true;
    yield* this.tempo(0.95, (k) => (this.pk = pega ? k : 1 - k));
    if (pega) return;
    // volta para dentro da caixa
    const dentro = this.base.localToWorld(new THREE.Vector3(CAIXA.x - 0.2, -CAIXA.y + 0.06, 0.4)), de = this.prato.position.clone();
    this.resto = -1;
    yield* this.tempo(0.5, (k) => void this.prato.position.lerpVectors(de, dentro, k));
    this.prato.visible = false;
    sfx.click();
  }
  private enche(r: number): void {
    this.resto = r;
    (this.prato.userData.resto as (k: number) => void)(r);
  }
  /** voltou da cena de comer em primeira pessoa */
  comido(f: number): void {
    if (this.resto >= 0) this.enche(f > 0.8 ? 0 : 1 - f);
  }
  private solta(): void {
    const i = this.pe.caixas.indexOf(this.tampa);
    if (i >= 0) this.pe.caixas.splice(i, 1);
  }
  /** leva o objeto de onde está até a mão, com a mão grudada na alça */
  private *ergue(i: number, T: number): Passos {
    const g = this.bancos[i];
    this.pega.corpo = false;
    yield* this.tempo(0.45, (k) => (this.alca(g), (this.pega.w = k)));
    this.d.scene.attach(g);
    const p = g.position.clone(), q = g.quaternion.clone(), a = new THREE.Vector3(), b = new THREE.Quaternion();
    sfx.click();
    yield* this.tempo(T, (k) => {
      this.naMao(a, b);
      g.position.lerpVectors(p, a, k).addScaledVector(_y, Math.sin(k * Math.PI) * 0.06);
      g.quaternion.slerpQuaternions(q, b, k);
      (g.userData.abre as (k: number) => void)(Math.min(g.userData.k ?? 0, 1 - ss(0, 0.6, k)));
      this.alca(g);
    });
    g.userData.k = 0;
    this.mao = i;
    this.pega.corpo = true;
  }
  private *tira(i: number): Passos {
    const v = vaoBanco(i);
    const p = this.chao(CAIXA.x + 0.4, v.z + 0.2), alvo = this.chao(CAIXA.x, v.z + 0.2);
    yield* this.vai([p], giroDe(p, alvo));
    const longe = this.chao(CAIXA.x + 0.75, v.z + 0.2), de = this.pe.pos.clone();
    const erg = this.ergue(i, 0.9);
    let s = 0;
    erg.next();
    for (;;) {
      const dt: number = yield;
      s += dt;
      // sai do vão puxando para trás, sem raspar na grade
      this.pe.pos.lerpVectors(de, longe, ss(0.45, 1.25, s));
      if (erg.next(dt).done) return;
    }
  }
  private *recolhe(i: number): Passos {
    const g = this.bancos[i], r = giroDe(this.pe.pos, g.position);
    const p = g.position.clone().add(_v.set(-Math.sin(r) * 0.5 - Math.cos(r) * 0.2, 0, -Math.cos(r) * 0.5 + Math.sin(r) * 0.2));
    yield* this.vai([p], r);
    g.userData.k = 1;
    this.faz({ a: 'tira', i });
    yield* this.ergue(i, 0.8);
  }
  private *poe(): Passos {
    const i = this.mao, g = this.bancos[i], at = this.onde.clone(), r = this.rumo, y = giroDe(this.pe.pos, at);
    this.fantasma.visible = false;
    const p = at.clone().add(_v.set(-Math.sin(y) * 0.55 - Math.cos(y) * 0.18, 0, -Math.cos(y) * 0.55 + Math.sin(y) * 0.18));
    this.anel.visible = true;
    yield* this.vai([p], y);
    this.mao = -1;
    this.pega.corpo = false;
    const p0 = g.position.clone(), q0 = g.quaternion.clone(), q1 = new THREE.Quaternion().setFromAxisAngle(_y, r);
    yield* this.tempo(1, (k) => {
      g.position.lerpVectors(p0, at, ss(0, 0.75, k));
      g.quaternion.slerpQuaternions(q0, q1, ss(0, 0.75, k));
      (g.userData.abre as (k: number) => void)(ss(0.35, 1, k));
      this.alca(g);
    });
    sfx.thunk();
    this.anel.visible = false;
    g.userData.k = 1;
    const l = this.d.carreta.root.worldToLocal(at.clone());
    this.faz({ a: 'poe', i, x: l.x, z: l.z, g: r - this.rumoCarreta });
    yield* this.tempo(0.4, (k) => (this.pega.w = 1 - k));
  }
  private get rumoCarreta(): number {
    this.d.carreta.root.getWorldQuaternion(_q);
    return new THREE.Euler().setFromQuaternion(_q, 'YXZ').y;
  }
  private *guarda(): Passos {
    const i = this.mao, g = this.bancos[i], v = vaoBanco(i);
    const p = this.chao(CAIXA.x + 0.75, v.z + 0.2), alvo = this.chao(CAIXA.x, v.z + 0.2);
    yield* this.vai([p], giroDe(p, alvo));
    const perto = this.chao(CAIXA.x + 0.4, v.z + 0.2);
    this.mao = -1;
    this.pega.corpo = false;
    this.base.attach(g);
    const p0 = g.position.clone(), q0 = g.quaternion.clone(), q1 = new THREE.Quaternion();
    const boca = v.clone().setX(v.x + 0.36);
    yield* this.tempo(1.15, (k) => {
      this.pe.pos.lerpVectors(p, perto, ss(0.35, 1, k));
      if (k < 0.55) g.position.lerpVectors(p0, boca, ss(0, 0.55, k));
      else g.position.lerpVectors(boca, v, ss(0.55, 1, k));
      g.quaternion.slerpQuaternions(q0, q1, ss(0, 0.5, k));
      this.alca(g);
    });
    sfx.thunk();
    this.casa(i);
    this.fantasma.visible = false;
    yield* this.tempo(0.35, (k) => (this.pega.w = 1 - k));
  }
  /** pé plantado na frente do banco: distância do assento até o tornozelo */
  private get passada(): number {
    return this.pe.ator.rig.m.leg * 0.51;
  }
  private *senta(i: number): Passos {
    const { pe } = this, g = this.bancos[i], r = new THREE.Euler().setFromQuaternion(g.quaternion, 'YXZ').y;
    const f = new THREE.Vector3(Math.sin(r), 0, Math.cos(r)), l = new THREE.Vector3(Math.cos(r), 0, -Math.sin(r));
    const frente = g.position.clone().addScaledVector(f, this.passada);
    // de trás ou de lado, dá a volta no banquinho
    const d = _v.copy(pe.pos).sub(g.position), atras = d.dot(f) < 0.25, lado = d.dot(l) >= 0 ? 1 : -1;
    const pts = atras ? [g.position.clone().addScaledVector(l, lado * 0.62), g.position.clone().addScaledVector(l, lado * 0.45).addScaledVector(f, 0.62), frente] : [frente];
    if (!this.faz({ a: 'senta', i, q: 'eu' })) return;
    this.anel.visible = false;
    yield* this.vai(pts, r);
    pe.travado = true;
    pe.ator.play('sentar', { seat: ASSENTO }, true);
    yield* this.tempo(1.25, (k) => {
      this.s = k;
      pe.pos.lerpVectors(frente, g.position, k);
      pe.altura = 1.5 - 0.42 * k;
    });
    this.sentado = i;
  }
  private *levanta(): Passos {
    const { pe } = this, i = this.sentado, g = this.bancos[i], r = pe.yaw;
    const frente = g.position.clone().add(_v.set(Math.sin(r), 0, Math.cos(r)).multiplyScalar(this.passada));
    yield* this.tempo(1.05, (k) => {
      this.s = 1 - k;
      pe.pos.lerpVectors(g.position, frente, k);
      pe.altura = 1.08 + 0.42 * k;
    });
    pe.ator.play('parado', {}, true);
    pe.travado = false;
    this.sentado = -1;
    this.faz({ a: 'levanta', q: 'eu' });
  }
  /* ---------------- corpo ---------------- */
  /** onde o banquinho anda na mão direita, no mundo */
  private naMao(p: THREE.Vector3, q: THREE.Quaternion): void {
    const { pos, yaw, ator } = this.pe, a = this.alcaCorpo(ator.rig.m);
    q.setFromAxisAngle(_y, yaw - Math.PI / 2);
    p.set(a[0], a[1], a[2]).applyAxisAngle(_y, yaw).add(pos);
    p.sub(_w.set(0, 0.5 - 0.012, 0.0075).applyQuaternion(q));
  }
  private alcaCorpo(m: Metrics): V3 {
    return [-(m.side + 0.1), m.shoulder[1] - m.arm * 0.985 - m.kn[0] + CARGA_Y, 0.05];
  }
  private corpo = (q: Pose, m: Metrics): Pose => {
    let o: Pose = q;
    const { pos, yaw } = this.pe;
    if (this.s > 0 && this.s < 1) {
      // o pé não sai do lugar: o quadril vai para trás e desce, o tronco inclina para a frente no meio
      const k = this.s, z = this.passada, em = this.pe.emPe(m), a = Math.sin(Math.PI * k);
      const anda = (p: Pose, dz: number): Pose => ({ ...p, hips: [p.hips[0], p.hips[1], p.hips[2] + dz], L: { ...p.L, at: [p.L.at[0], p.L.at[1], p.L.at[2] + dz] }, R: { ...p.R, at: [p.R.at[0], p.R.at[1], p.R.at[2] + dz] }, fL: { ...p.fL, at: [p.fL.at[0], p.fL.at[1], p.fL.at[2] + dz] }, fR: { ...p.fR, at: [p.fR.at[0], p.fR.at[1], p.fR.at[2] + dz] } });
      o = this.mix(anda(em, z * k), anda(q, -z * (1 - k)), k);
      o = { ...o, spine: [o.spine[0] + 0.5 * a, o.spine[1], o.spine[2]], neck: [o.neck[0] - 0.2 * a, o.neck[1], o.neck[2]], hips: [o.hips[0], o.hips[1], o.hips[2] - 0.05 * a] };
      for (const s of ['L', 'R'] as const) {
        const H = o[s];
        o[s] = { ...H, at: [H.at[0], H.at[1] - 0.05 * a, H.at[2] + 0.12 * a] };
      }
    }
    if (this.resto >= 0) o = this.comPrato(o, m);
    const { p, t: eixo, w, corpo } = this.pega;
    if (w > 0) {
      const volta = (v: THREE.Vector3, sub: boolean): V3 => {
        _w.copy(v);
        if (sub) _w.sub(pos);
        _w.applyAxisAngle(_y, -yaw);
        return [_w.x, _w.y, _w.z];
      };
      const c = corpo ? this.alcaCorpo(m) : volta(p, true), e = corpo ? ([0, 0, 1] as V3) : volta(eixo, false);
      if (e[2] < -0.05 || (Math.abs(e[2]) <= 0.05 && e[0] > 0)) for (const k of [0, 1, 2]) e[k] = -e[k];
      // alça baixa ou longe: dobra o joelho e o tronco
      const b = Math.max(0, Math.min(1, (0.78 - c[1]) / 0.5)) * w, l = Math.max(0, Math.min(1, (Math.hypot(c[0], c[2]) - 0.42) / 0.4)) * w * (corpo ? 0 : 1);
      o = { ...o, hips: [o.hips[0], o.hips[1] - 0.24 * b, o.hips[2] - 0.1 * b], spine: [o.spine[0] + 0.62 * b + 0.3 * l, o.spine[1], o.spine[2]], neck: [o.neck[0] - 0.15 * b, o.neck[1], o.neck[2]] };
      const alto = Math.max(0, Math.min(1, (c[1] - 0.85) / 0.3));
      const R: HandP = { at: c, dir: [0.25, -0.95 * (1 - alto) + 0.2 * alto, 0.75 * alto], palm: [0.95 * (1 - alto), -0.4 * alto, 0.2], elbow: [-0.55, -0.35, -0.8], curl: [0.4, 0.8, 0.84, 0.86, 0.88], fan: 0, hold: 1, bar: { c, t: e, rim: 0.0125 } };
      if (w >= 1) o.R = R;
      else {
        // até encostar, a mão vai pelo ar; a barra só vale no fim
        const M = this.mix<HandP>({ ...o.R, bar: undefined }, { ...R, at: [c[0] - 0.02, c[1] + m.kn[0], c[2] - 0.02], bar: undefined, hold: 0, curl: [0.2, 0.3, 0.32, 0.34, 0.36] }, w);
        o.R = { ...M, bar: undefined };
      }
    }
    return o;
  };
  /** mão esquerda por baixo do prato, na altura do peito; sentado, a direita leva o garfo do prato à boca */
  private comPrato(q: Pose, m: Metrics): Pose {
    const { pos, yaw, ator } = this.pe, k = this.pk;
    const P = _v.set(0.03, m.shoulder[1] - 0.33 + q.hips[1], m.front + 0.215 + q.hips[2]).clone();
    this.pEm.copy(P);
    if (k < 1) P.lerp(_w.copy(this.pDe).sub(pos).applyAxisAngle(_y, -yaw), 1 - k);
    const b = Math.max(0, Math.min(1, (m.shoulder[1] - 0.45 - P.y) / 0.45));
    const vem = Math.min(1, k * 3 + (this.prato.visible ? 0.35 : 0));
    const L: HandP = { at: [P.x + 0.172, P.y - 0.042, P.z - 0.075], dir: [-0.86, -0.03, 0.5], palm: [0, 1, 0.03], elbow: [0.8, -0.8, -0.35], curl: [0.1, 0, 0, 0, 0.02], fan: 0.2, hold: 0 };
    const o: Pose = { ...q, L: this.mix<HandP>(q.L, L, Math.min(1, vem)), spine: [q.spine[0] + 0.5 * b, q.spine[1], q.spine[2]] };
    this.pEm.copy(P).applyAxisAngle(_y, yaw).add(pos);
    if (this.sentado < 0 || this.come <= 0) return o;
    const e = ator.rig.point('eyeL'), c = this.come % 1, sobe = ss(0.18, 0.36, c) * (1 - ss(0.46, 0.62, c)), fim = ss(0.62, 0.75, c) * (1 - ss(0.93, 1, c));
    const T = new THREE.Vector3(P.x - 0.035, P.y + 0.026 + 0.05 * fim, P.z - 0.01 - 0.05 * fim).lerp(new THREE.Vector3(0, e.y - 0.068, e.z + 0.028), sobe);
    T.y += Math.sin(sobe * Math.PI) * 0.03;
    const F = new THREE.Vector3(0.68, -0.6, 0.12).normalize().lerp(new THREE.Vector3(0.62, 0.1, -0.72).normalize(), sobe).normalize();
    const G = T.clone().addScaledVector(F, -0.122), D = new THREE.Vector3(0.42, -0.05, 0.9);
    D.addScaledVector(F, -D.dot(F)).normalize();
    const pal = new THREE.Vector3().crossVectors(F, D);
    this.gP.copy(T).applyAxisAngle(_y, yaw).add(pos);
    this.gF.copy(F).applyAxisAngle(_y, yaw);
    o.R = { at: G.toArray(), dir: D.toArray(), palm: pal.toArray(), elbow: [-0.8, -0.8, -0.2], curl: [0.4, 0.5, 0.7, 0.8, 0.8], fan: 0, hold: 1, bar: { c: G.toArray(), t: F.toArray(), rim: 0.0055 } };
    const mast = c > 0.46 ? Math.sin(c * 60) * 0.012 : 0;
    return { ...o, neck: [o.neck[0] + 0.1 + mast, o.neck[1], o.neck[2]] };
  }
  private pratoPasso(dt: number): void {
    if (this.resto < 0) return void (this.talher.visible = false);
    this.prato.position.copy(this.pEm);
    this.prato.rotation.y = this.pe.yaw;
    const come = this.sentado >= 0 && !this.cena && this.resto > 0;
    if (!come) this.come = 0;
    else {
      const antes = this.come;
      this.come += antes === 0 ? 1e-4 : dt / 3.6;
      if (antes % 1 < 0.41 && this.come % 1 >= 0.41) {
        this.enche(Math.max(0, this.resto - 1 / 16 < 0.03 ? 0 : this.resto - 1 / 16));
        this.engoliu?.(1 / 16);
      }
    }
    this.talher.visible = come;
    if (!come) return;
    const F = this.gF, X = _v.crossVectors(_y, F).normalize().clone();
    this.talher.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new THREE.Vector3().crossVectors(F, X), F));
    this.talher.position.copy(this.gP);
  }
  /* ---------------- quadro (depois do Pe) ---------------- */
  passo(dt: number): void {
    const { pe } = this;
    if (pe.estado !== 'pe') {
      this.fantasma.visible = this.anel.visible = false;
      return;
    }
    if (this.cena) {
      if (this.cena.next(dt).done) this.cena = null;
    }
    if (this.mao >= 0) {
      const g = this.bancos[this.mao];
      this.naMao(g.position, g.quaternion);
      this.pega.w = 1;
    }
    this.pratoPasso(dt);
    if (!this.cena && this.mao < 0 && this.sentado < 0 && this.resto < 0) {
      if (pe.ator.over === this.corpo) pe.ator.over = null;
      this.pega.w = this.s = 0;
    } else pe.ator.over ??= this.corpo;
    pe.ombro = this.sentado < 0 && longeDe(pe.pos, this.frenteCaixa) < 4.5 ? 0.62 : 0;
    pe.pedras = this.e.bancos.flatMap((b, i) => (b ? [{ x: this.bancos[i].position.x, z: this.bancos[i].position.z, r: 0.2 }] : []));
    if (this.amostra && ((this.amostraT -= dt) <= 0 || this.cena || this.mao >= 0)) {
      this.amostra.removeFromParent();
      this.amostra = null;
    }
    if (!this.cena) this.contorno();
  }
  private contorno(): void {
    const { fantasma: f, anel, pe } = this, abre = f.userData.abre as (k: number) => void;
    f.visible = anel.visible = false;
    if (this.sentado >= 0) return;
    const cor = (k: number): void => (this.tinta.color.setHex(k), (anel.material as THREE.MeshBasicMaterial).color.setHex(k), undefined);
    const b = this.botoes()[0];
    if (this.mao >= 0) {
      f.visible = true;
      if (b?.id === 'guarda') {
        // acende só o vão deste banquinho
        cor(VERDE);
        abre(0);
        this.base.updateWorldMatrix(true, false);
        f.position.copy(this.base.localToWorld(vaoBanco(this.mao)));
        this.base.getWorldQuaternion(f.quaternion);
        return;
      }
      // no meio da tela, ao lado do ombro: o corpo não tapa o contorno
      const y = pe.mirada, r = 1.35, o = pe.ombro * 0.9;
      this.onde.set(pe.pos.x + Math.sin(y) * r - Math.cos(y) * o, 0, pe.pos.z + Math.cos(y) * r + Math.sin(y) * o);
      this.onde.y = pe.chao(this.onde.x, this.onde.z);
      this.rumo = giroDe(this.onde, this.chao(CAIXA.x + 0.3, 0));
      this.pode = pe.cabe(this.onde, 0.3) && this.e.bancos.every((q, i) => !q || longeDe(this.bancos[i].position, this.onde) > 0.62);
      cor(this.pode ? VERDE : VERMELHO);
      abre(1);
      f.position.copy(this.onde);
      f.quaternion.setFromAxisAngle(_y, this.rumo);
      anel.visible = true;
      anel.position.copy(this.onde);
      anel.position.y += 0.012;
    } else if (b && /^s\d$/.test(b.id)) {
      cor(VERDE);
      anel.visible = true;
      anel.position.copy(this.bancos[+b.id[1]].position);
      anel.position.y += 0.012;
    }
  }
  dispose(): void {
    this.solta();
    this.pe.toque = null;
    this.pe.ombro = 0;
    this.pe.pedras = [];
    for (const o of [this.base, this.fantasma, this.anel, this.prato, this.talher, ...(this.amostra ? [this.amostra] : []), ...this.bancos]) {
      o.removeFromParent();
      o.traverse((q) => (q as THREE.Mesh).geometry?.dispose());
    }
    this.tinta.dispose();
    (this.anel.material as THREE.Material).dispose();
    if (this.liso) this.liso.visible = true;
  }
}
