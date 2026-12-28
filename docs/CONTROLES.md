# Controles de toque e avisos — módulos compartilhados

Feedback dos testadores: "o toque não é suave", "as mensagens são grandes demais no meio da tela",
"quero jogar sozinho, sem bots". Tudo abaixo existe para resolver isso **uma vez** e reaproveitar em
todos os jogos.

- `src/ui/touch/` — joystick flutuante, arrastar para olhar, botões, preferências, "Jogar sozinho"
- `src/ui/notify.ts` — avisos pequenos no topo (fila, sem duplicados, safe-area)

## 1. Joystick flutuante

```ts
import { createJoystick } from '../../ui/touch';

const joy = createJoystick(rootEl, { zoneTop: 0.2 }); // rootEl = container do jogo (tela cheia)
// a cada quadro:
const s = joy.read(); // { x, y, mag, active }  x: direita +, y: BAIXO + (use -s.y para "frente")
// ao sair:
joy.destroy();
```

- **Flutuante (padrão):** a base aparece **onde o polegar toca** na zona (metade esquerda abaixo de
  `zoneTop`; no modo canhoto vai para a direita sozinho), então a direção nunca "vira" por o dedo cair
  fora do centro. Fora do toque mostra um anel apagado na posição de descanso.
- **Fixo** (preferência): a base fica parada na posição escolhida; se o polegar cair longe dela (> 1,1 R),
  a base vem até o dedo em vez de começar puxando para o lado errado.
- Posição de descanso/fixa = preferência `joyPos` (fração da tela, medida a partir da borda do lado do
  joystick), sempre limitada a ficar **bem dentro da tela** e fora das margens `--edge-*`.
- Zona morta radial (`deadZone`, padrão 0.1), curva expo (`expo`), saída suavizada por **mola
  criticamente amortecida** (`smoothing` = ω, padrão 30 ≈ 0,13 s), raio pelo **tamanho físico** da tela
  × preferência "Tamanho do joystick"; se o dedo passa muito do anel, o anel acompanha.
- `read()` pode ser chamado várias vezes por quadro (avança a mola até "agora"); `raw()` dá o valor sem
  mola. `reset()` solta na hora; `setEnabled(false)` esconde e ignora toques.
- Zona própria: `zone: (x, y, rect) => boolean` (coordenadas relativas ao container).

## 2. Arrastar para olhar (1ª pessoa)

```ts
import { createLook } from '../../ui/touch';
const look = createLook(rootEl);              // pega qualquer dedo que o joystick não pegou
const [dYaw, dPitch] = look.consume(dt);      // radianos; dYaw + = virar à direita, dPitch + = olhar p/ baixo
yaw -= dYaw; pitch = clamp(pitch - dPitch, ...);
```

Baseado em delta (não em posição), com eventos agrupados (`getCoalescedEvents`), suavização
exponencial sub-quadro (o total é conservado — sem "atraso de lerp"), aceleração leve em movimentos
rápidos, inércia curta ao soltar, sensibilidade/inverter-Y das preferências e giroscópio opcional.

## 3. Pronto para 1ª pessoa: `FpsControls`

Mesma interface do antigo `FpsInput` da Casa 3D (`dir()`, `consumeLook()`, `key()`, `show()`,
`dispose()`, `enabled`). Adotar é **trocar a classe**:

```ts
// src/home3d/... (antes)
this.input = new FpsInput(layer);
// (depois)
import { FpsControls } from '../ui/touch';
this.input = new FpsControls(layer);          // dir() = [direita, frente]; consumeLook() = [dYaw, dPitch]
```

As convenções de sinal são as mesmas do `FpsInput` (`yaw -= lx; pitch -= ly`). O joystick próprio
(`.h3-joy`) pode ser apagado. Pastas ainda **não** migradas (outros agentes editando ao mesmo tempo):
`src/home3d`, `src/games/cozinha`, `src/games/floresta`, `src/games/voo`, `src/games/cor` — a troca acima
é tudo o que falta nelas.

## 4. Regras de multitoque (por que é seguro)

Todos os controles de um container passam por um único roteador (`surfaceOf(el)`):

- Cada dedo (`pointerId`) pertence a **no máximo um** controle (joystick tem prioridade sobre olhar), então
  andar + olhar ao mesmo tempo funciona.
- `setPointerCapture` no início: o dedo que arrasta **por cima de um botão nunca aciona o botão**.
- Toques que **começam** em `button, a, input, select, textarea, label, [data-touch-ignore], .tc-btn`
  não viram joystick/olhar. Marque painéis/modais com `data-touch-ignore`.
- `pointercancel`, `lostpointercapture`, `blur` e app indo para o fundo soltam tudo (nada de "dedo preso").

Botões de ação: `bindButton(el, { onPress, onRelease, onHold, repeatMs })` — dispara no `pointerdown`,
aperta visualmente na hora, área mínima 56 px.

## 5. Preferências (Ajustes → Controles)

`renderControlsSettings(host)` desenha a seção no painel de Ajustes global (já ligado em `src/ui/ui.ts`
no `#controls-settings`), com opções grandes:

| Opção | Campo | Valores |
| --- | --- | --- |
| Analógico | `joyMode` | `'float'` (padrão) / `'fixed'` |
| Tamanho do joystick | `joySize` | `'S'` / `'M'` / `'G'` (`JOY_MUL`; raio em px: `joyRadius()`) |
| Posição do analógico | `joyPos` | `{x, y}` em fração da tela — prévia ao vivo: "Arraste o analógico para onde for confortável" |
| Sensibilidade da câmera | `lookSens` | multiplicador 0.4–2.5 (controle deslizante, padrão 1) |
| Modo canhoto | `lefty` | joystick à direita, ações à esquerda |
| Inverter vertical / Giroscópio | `invertY` / `gyro` | |
| Vibração | `save.haptics` | |
| Restaurar padrão | — | volta tudo |

API para os jogos (Floresta, Cozinha, Casa, Voo… podem ler mesmo sem usar o `Joystick`):

```ts
import { getControlPrefs, onControlPrefs, joyRadius } from '../../ui/touch';
const p = getControlPrefs();          // { joyMode, joySize, joyPos, lookSens, lefty, invertY, gyro }
const off = onControlPrefs((p) => relayout(p));   // chame off() ao sair
const yawPerPx = 0.0055 * p.lookSens;
```

Guardado em `localStorage['bw-controls']` (o formato antigo `sens: low|mid|high` é migrado sozinho).

## 6. Margens de borda (`--edge-*`) — barra de navegação do Android

No WebView do Capacitor `env(safe-area-inset-*)` costuma ser **0** mesmo com a barra de 3 botões do
Android por cima do jogo (direita em paisagem, embaixo em retrato) → botões colados na borda eram
apertados sem querer (recadinho disparado, jogo fechado). `src/ui/styles.css` define em `:root`:

| Var | Toque + paisagem | Toque + retrato | Mouse |
| --- | --- | --- | --- |
| `--edge-l` | max(inset, 44px) | max(inset, 12px) | 12px |
| `--edge-r` | max(inset, 48px) | max(inset, 12px) | 12px |
| `--edge-b` | max(inset, 14px) | max(inset, 44px) | 12px |
| `--edge-t` | max(inset, 8px) | max(inset, 8px) | 8px |

Regras: todo botão/HUD de jogo usa `left: var(--edge-l)` / `right: var(--edge-r)` /
`bottom: var(--edge-b)` (não `12px` fixo). Em JS (canvas, zonas de toque): `edges()` → `{t,l,r,b}` em px.
O joystick já respeita (descanso fora das margens; toque na faixa da barra não vira joystick).
Barras de recadinhos/emotes: **popover compacto** que abre num botão e fecha no próximo toque — nunca uma
coluna permanente na borda.

## 7. "Jogar sozinho, sem bots"

```ts
import { isSolo, soloToggle } from '../../ui/touch';
menuEl.appendChild(soloToggle('meu-jogo', (on) => lobby.setSolo(on), t('x.solo.sub', 'sem bots')));
if (!isSolo('meu-jogo')) spawnBots();
```

Lembrado por jogo (`localStorage['bw-solo']`). Visitantes online **reais** continuam aparecendo.

## 8. Avisos (`src/ui/notify.ts`)

| Função | Uso |
| --- | --- |
| `notify(texto, { icon, kind, ms, key })` | pílula pequena (12,5 px, semitransparente) no **cantinho superior esquerdo**, abaixo do HUD; máx. 2 visíveis, fila curta, repetidos viram "×2", some em ~3,2 s |
| `objective(texto \| null, { icon })` | chip minúsculo e persistente no canto superior direito com o objetivo atual |
| `setNotifyAlign('left' \| 'center')` | centraliza os avisos (jogo com HUD ocupando o canto esquerdo) |
| `bigMoment(texto, { icon, sub, side, color })` | "momento grande" (rodada, recorde) — faixa curta no topo, ≤ 1,2 s |
| `tipChip(texto, { anchor, id })` | dica dispensável colada a um controle |
| `setNotifyTop(px)` / `resetNotifyTop()` | coloca os avisos logo abaixo do HUD do jogo |
| `clearNotify()` | limpa tudo ao sair do jogo |

**Regra:** nada de caixa de dica no centro durante o jogo ("tinha que ser no cantinho"). Contagens 3-2-1 e títulos de rodada vão para
o terço de cima, pequenos, e somem rápido.

## Onde já está aplicado

| Jogo | Mudança |
| --- | --- |
| Desastres (`src/games/disaster`) | joystick flutuante (andar/subir escada) no lugar das setas; pular do outro lado (troca no canhoto); cartões do meio → `bigMoment` + `notify` + `objective`; `--edge-*`; "Jogar sozinho" no resumo |
| Rally (`src/games/rally`) | avisos via `notify`; textos flutuantes e "Ops!" menores e mais altos; "Jogar sozinho" na garagem (sem carros-fantasma); canhoto troca acelerar/frear; recadinhos em popover; `--edge-*` |
| Fábrica Estelar (`src/games/tycoon`) | joystick de arrastar com raio físico, zona morta, mola, anel que acompanha e cancelamento seguro; 3-2-1 menor e no alto; `--edge-*` |
| Tubo (`src/games/tubo`) | combo e faixa de zona menores; `--edge-*` |
| Global (`src/ui/ui.ts`) | `UI.toast` usa `notify`; seção Controles no Ajustes |

## Câmera dos jogos 3D (`src/3d/camview.ts`)

Componente compartilhado para o botão de câmera no topo da tela (como nos jogos de blocos):
**1ª pessoa → 3ª pessoa (atrás) → 3ª pessoa de frente (selfie) → 1ª**. Padrão: 1ª pessoa; o modo fica
salvo por jogo (`localStorage` `camview:<jogo>`).

```ts
import { CamView } from '../../3d/camview';
const cam = new CamView('meujogo');                       // lembra o modo
cam.mountButton(barraDoTopo, { cls: 'meu-btn', label: t('x.cam', 'Trocar câmera') });
cam.onChange = (m) => avatar.setVisible(m !== 'fp');     // Bloop de papel: PaperChar.setVisible
// a cada quadro (yaw: 0 = +z; pitch > 0 = olhando para cima):
if (cam.firstPerson) { /* câmera nos olhos + item na mão (ex.: noites/fpview.ts) */ }
cam.pose({ x, y: chao, z, yaw, pitch, eye: 1.2, dist: 5.5, smooth: 0.08, dt, block }, camera);
```

- `block(x0,y0,z0,x1,y1,z1)` devolve a fração livre (0..1) do olho até a câmera — a 3ª pessoa encosta
  em árvores/paredes em vez de atravessar (Noites usa `Sim.collide` em 8 pontos).
- Em 1ª pessoa: esconda o próprio avatar, desenhe o item na mão e use mira no centro da tela.
- Exemplo completo: `src/games/noites/game.ts` (`camv`, `camBlock`, `placeCameraFP`).

---

## 9. Teclado, mouse e controle (`src/ui/input`) — vale para TODOS os jogos

Uma camada só liga os três aparelhos (toque, teclado+mouse, controle) aos jogos **sem que o jogo precise mudar**.
Liga sozinha em `src/main.ts` (`initInput()` — `src/ui/input/boot.ts`).

| Peça | Arquivo | O que faz |
|---|---|---|
| Modo | `state.ts` | `html[data-input=touch\|kbm\|pad]` pelo último evento REAL de cada aparelho (troca na hora, nos dois sentidos). `onInputMode(fn)`. |
| Teclas | `bindings.ts` | Ações lógicas remapeáveis (guardadas em `bw-keys`): W A S D, Espaço pular, Shift correr, clique esq./dir. ação 1/2, F usar, E mochila, Q largar, 1–9 e roda do mouse = barra de itens, Tab jogadores, F5 câmera, Esc pausa/voltar. |
| Controle | `gamepad.ts` | Gamepad API (mapeamento *standard*): analógico esq. anda, dir. olha, A/✕ pular, B/○ correr, X/□ usar, Y/△ mochila, LB/RB itens, LT/RT ação 2/1, Start pausa, Select jogadores, R3 = "botões da tela". Família pelo `id` (Xbox / PlayStation / Switch / genérico) → `html[data-pad]` e desenhos `padGlyph()`. Vibração `padRumble()` (espelha `core/haptics`). |
| Mapa por jogo | `gamemap.ts` | O que cada ação aciona em cada jogo: uma tecla que o jogo já escuta (evento sintético), um botão do HUD (`{ sel }` → pointerdown/up + click) ou `'pass'` (clique no centro). |
| Roteador | `router.ts` | Decide jogo × menu (`context.ts`: o que está no meio da tela é o canvas/superfície de toque ou um overlay?), traduz e entrega. Em menu, setas/direcional/analógico andam o foco. |
| Mouse preso | `lock.ts` | Jogo 3D de olhar: 1º clique prende o mouse na mira (ponto central `.in-xhair`); menu/inventário/diálogo solta sozinho; Esc com o mouse preso vira a pausa do jogo. |
| Cursor | `cursor.ts` | Jogos de apontar (`cursor: true` no mapa): o analógico move um cursor e A/RT clicam/arrastam. |
| HUD de PC | `src/ui/pc/hud.ts` | Some com o joystick e os botões só-de-toque (`.in-hide`), põe o selo da tecla/botão em cada botão de ação, dicas que somem, lista de jogadores (Tab/Select). |

**Como os analógicos e o mouse chegam ao jogo:** pelo que o jogo já usa — `Joystick.read()/raw()` recebe o analógico
esquerdo (e o teclado, com `kbJoy`) e `LookDrag.consume()` recebe o mouse preso e o analógico direito
(sensibilidades em Ajustes → Controles). Quem usa `createJoystick`/`createLook`/`FpsControls` não faz nada.

### Para o jogo ficar 100 % (3 passos, poucos minutos)

1. **Marque os botões do HUD** com `data-act`: `jump · run · primary · secondary · interact · inventory · drop · camera · pause`
   (ex.: `<button data-act="jump">`). O mapa padrão procura esses seletores; teclado e controle passam a apertar o
   botão de verdade (mesmo código do toque) e o selo da tecla aparece nele.
2. **Se o jogo escuta teclas próprias** diferentes do padrão, registre em `MAPS` de `gamemap.ts` (uma linha):
   `meujogo: { acts: { interact: 'KeyE', inventory: [{ sel: '.bag' }, 'KeyI'] }, hot: { sel: '.slot', on: '.sel' } }`.
   Opções: `hot` (barra de itens: roda/LB·RB/1–9), `hide` (botões só de toque a esconder), `crosshair: false` (o jogo já tem mira),
   `cursor: true` (jogo de apontar), `kbJoy: true` (não escuta WASD: o teclado entra pelo Joystick), `raw: true`
   (usa o teclado inteiro), `pad: { 2: 'KeyF' }` (botão do controle com função própria), `moveHint`.
3. **Menus e diálogos**: use `<button>` de verdade (ou `role="button"`) e, em telas por cima do jogo, `role="dialog"`
   (ou `data-input-ctx="menu"`) — o mouse solta e o foco entra sozinho. Registre o fechar com `pushBack()` (`core/back.ts`):
   Esc / B / "voltar" do Android fecham pela mesma pilha.

Não faça: `preventDefault` em teclas que o jogo não usa; listeners de `keydown` que ignoram `e.isTrusted === false`
(as teclas sintéticas da camada têm `isTrusted = false`); `setPointerCapture` sem `try` fora dos helpers de `ui/touch`.

### InputSource (Studio / Bloop Engine)

`createStudioInput({ root, canvas })` (`src/ui/input/index.ts`) devolve o `InputSource` do contrato de
`src/studio/play/hooks.ts`: `read()` por quadro dá `move`, `look`, `pressed`, `held` a partir do teclado+mouse (teclas
remapeáveis, mouse preso no canvas), do controle e do toque (Joystick/LookDrag que já estão na tela + botões marcados
com `data-in="jump|action|action2|run|interact|pause|photo|zoomIn|zoomOut"`). Não cria interface.

## 10. Navegação por foco (`src/ui/nav`) — TV, teclado e controle

Setas / direcional / analógico andam entre os elementos clicáveis **visíveis e não cobertos** da tela (teste com
`elementFromPoint`: um diálogo por cima tira sozinho o que está atrás — não há armadilha de foco). Anel `.nav-ring`
bem visível; Enter/Espaço/A confirmam; Esc/B "voltar" sempre fecha (pilha `pushBack`). Sem marcação obrigatória.
Opcional: `data-nav-default` (foco inicial da tela) e `data-nav-skip`. No carrossel do hub ← → trocam de jogo.

## 11. Ergonomia e idade (`src/ui/touch/ergo.ts`, `idade.ts`)

Na primeira entrada em um jogo o app pergunta a idade **por ícones** (5–6 · 7–9 · 10–12 · 13+ · adulto; dá para pular;
muda em Ajustes → Controles → Idade). A faixa só serve para os controles e fica no aparelho (`bw-controls`).

| Faixa | alcance | tamanho | alvo mín. | vão | mira assistida | segurar | zona morta | olhar |
|---|---|---|---|---|---|---|---|---|
| 5–6 | 0,68 | ×1,18 | 64 px | 14 px | ×2 | ×0,75 | 0,16 | ×0,85 |
| 7–9 | 0,78 | ×1,10 | 60 px | 12 px | ×1,5 | ×0,85 | 0,13 | ×0,92 |
| 10–12 | 0,92 | ×1 | 56 px | 10 px | ×1,15 | ×1 | 0,10 | ×1 |
| 13+ | 1 | ×1 | 56 px | 8 px | ×1 | ×1 | 0,10 | ×1 |
| adulto | 1,06 | ×1 | 56 px | 8 px | ×1 | ×1 | 0,10 | ×1 |
| (não disse) | 0,90 | ×1,05 | 56 px | 10 px | ×1,25 | ×1 | 0,10 | ×1 |

Quem usa: `Joystick` (tamanho e zona morta), `LookDrag` (olhar), `bindButton` (tempo de segurar), `AimPicker`
(mira assistida) e o CSS, pelas variáveis em `:root`: `--tc-scale`, `--tc-min`, `--tc-gap`, `--tc-jump-size`,
`--tc-jump-lift` (+ `html[data-age]`).

**Botão de pular — lugar padrão:** canto de baixo do lado da mão, **levantado** (nunca colado no canto nem em cima da
barra de itens): `right: calc(var(--edge-r) + 6px); bottom: calc(var(--edge-b) + var(--tc-jump-lift)); width/height: var(--tc-jump-size)`.
Atalho: dê a classe `tc-ergo-jump` ao botão (ou registre `ergoJump: '.seletor'` no `gamemap.ts`). A QA
(`scripts/qa/hud.mjs`) mede, por faixa de idade em 740×360, 915×412 e 1280×800: pulo fora da barra de itens e centro
do pulo entre `reachMin` e `reachMax` do canto.

### Fontes pesquisadas e o que foi adotado

- **Apple — Human Interface Guidelines, Game controls** (developer.apple.com/design/human-interface-guidelines/game-controls):
  controles frequentes ≥ 44×44 pt (secundários ≥ 28 pt), perto do polegar e fora das áreas de andar/olhar; analógico
  aparece onde o polegar encosta; câmera por toque direto; no controle A confirma, B cancela, direcional/analógico
  movem a seleção, Menu pausa; mostrar os desenhos do próprio controle; deixar remapear teclas. → Adotado: tudo isso
  (joystick flutuante já existia; foco por direcional; desenhos por família; remapear).
- **Epic — Designing for mobile in Fortnite** (dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite):
  ações principais nos cantos de baixo, alvo mínimo 44×44, no máximo 5–6 controles ativos, joystick dinâmico.
  → Adotado: pulo/ação no canto de baixo do lado da mão; botões só de contexto aparecem quando valem.
- **Unity (citando as Xbox Accessibility Guidelines)** (unity.com/blog/video-game-controls-phone-or-computer): alvos de
  ~15 mm no celular e espaço entre eles. → Adotado: mínimo de 56 px (≈ 9–10 mm num celular comum deitado) como piso
  e 60–64 px para os menores; vão de 8–14 px.
- **Material Design**: alvo de 48 dp com 8 dp de separação. → Piso de vão 8 px.
- **Anthony, Brown, Woodward e colegas (Univ. da Flórida) — toque de crianças** (init.cise.ufl.edu, lisa-anthony.com):
  crianças erram bem mais alvos que adultos (ordem de 23–46 % contra 17–32 % nos estudos, piores nos alvos menores e
  perto da borda) e "sobram" toques fora do alvo. *Números lidos de resumos/slides dos autores, não dos artigos
  completos.* → Adotado: alvos maiores e mais espaçados para 5–9, mira assistida ×1,5–2, segurar mais curto.
- **Fórum de desenvolvedores do Roblox — "The correct way to design mobile buttons"**
  (devforum.roblox.com/t/the-correct-way-to-design-mobile-buttons/2494558): botão de pulo de ~70 px em telas pequenas e
  ~120 px nas grandes; botões extras posicionados em relação ao pulo; analógico dinâmico em ~20–25 % do lado esquerdo.
  → Adotado: pulo como âncora, crescendo em tablet (até +25 %).
- **Comprimento do antebraço por idade** (pmc.ncbi.nlm.nih.gov/articles/PMC7543216): ~16,7 cm aos 5 anos → ~25,6 cm
  aos 13. → Usado como proporção para o fator de alcance (0,68 → 1).

**Limite honesto:** não achei medida publicada de alcance do polegar de crianças segurando celular deitado nem guia
oficial do sandbox de blocos mais famoso sobre isso; os fatores de alcance são uma estimativa proporcional ao tamanho
do braço e precisam de teste com crianças de verdade.

## 12. Anel de progresso em volta de botão (`src/ui/touch/ring.ts`)

`holdRing(botao, { color, track, gap, width })` → `.set(0..1)`. O anel **mede o botão** (ResizeObserver), segue o
formato dele (círculo, pílula, quadrado arredondado) e se ancora no centro da caixa de borda.

Causa geral dos anéis tortos: eram desenhados com medidas fixas (`inset:-5px` + máscara radial de 31 px, SVG de
100 px…) ancoradas na caixa de *padding*. Qualquer coisa que mudasse o tamanho real do botão (mínimo de 56 px do
`.tc-btn`, rótulo traduzido mais largo, media query, escala por idade) ou uma borda mais grossa embaixo deslocava o anel.
Já usam o helper: botão de arremesso do kit de interação (`handbtn.ts`) e o USAR das Anomalias.

## 13. Ajudantes (`src/ui/ajudantes.ts`)

Regra do Bloop World: bots/seguidores/trabalhadores automáticos chamam-se **Ajudantes**, são opcionais, nascem
**desligados (0)** e o jogador escolhe quantos.

```ts
import { ajudantesControl, ajudantesCount, onAjudantes } from '../../ui/ajudantes';
// menu inicial (src/ui/startmenu): p.custom(ajudantesControl('meujogo', { max: 3, sub: 'robôs que ajudam' }));
const n = ajudantesCount('meujogo', vagasLivres); // 0 = nenhum
onAjudantes((game, n) => game === 'meujogo' && ajustar(n)); // mudou no meio da partida
```

Guardado em `bw-ajudantes` (por jogo). Já adotado: Cozinha (quem já jogava com a equipe continua com ela).

## 14. Guia de adoção por jogo (estado e o que falta)

A camada já funciona em todo jogo que usa `Joystick`/`LookDrag`/`bindButton` de `src/ui/touch` — nada a
importar. O que cada jogo ainda pode fazer são retoques de poucas linhas. Medido com
`node scripts/qa/input.mjs <id> kbm,pad` e `node scripts/qa/hud.mjs <id> ergo`.

**Já adotados** (edições pequenas feitas na rodada de controles):

| jogo | o que foi feito |
|---|---|
| Mundo (`src/games/floresta/world/whud.ts`) | mapa em `gamemap.ts` com as teclas do próprio jogo (X quebrar · C colocar · E veículo · I mochila · Q ferramenta · Shift descer); o leque `.fw-btns` usa `--tc-jump-size`/`--tc-jump-lift` (pulo sai do canto e cresce por idade) |
| Jangada (`src/games/jangada/style.ts`) | pulo/ação/usar posicionados por `--jl`/`--js` (vêm de `--tc-jump-*`); Shift = agachar (em terra) ou mergulhar (na água) |
| Noites | só o mapa (`[data-b=use]`, `[data-b=bag]`, `.nc-slot`); o jogo não tem botão de pular (Espaço = ação) |

**Com dono — o que falta, em poucas linhas cada:**

- **Garimpo** — a cinemática de abertura conta como "jogo" (canvas no meio da tela), então Enter/A não a pulam.
  Marque o contêiner da cinemática com `data-input-ctx="menu"` (ou `role="dialog"`) e dê a ela um botão
  "Pular" de verdade (`<button>`): o foco cai nele sozinho. O anel de `.gb-dr` deve virar
  `holdRing(btn)` (`src/ui/touch/ring.ts`). Depois disso rode `input.mjs garimpo`.
- **Disaster** — já passa em teclado+mouse e controle (mouse preso, mira no centro, câmera em `.camview-btn`).
  Opcional: `data-act="jump"` no botão de pular para ganhar o selo da tecla.
- **Voo** — o manche não lê o `LookDrag` compartilhado, então não há mouse preso/olhar pelo analógico
  direito: troque a leitura do arrasto por `createLook(root)` + `look.consume(dt)` (ou leia `vin.rx/ry` e `vin.mdx/mdy`
  de `src/ui/input/state.ts`). O "Abandonar o voo?" não fecha no Voltar: registre com
  `pushBack(() => fechar())` de `src/core/back.ts`. `.voo-act svg.ring` → `holdRing`.
- **Cava & Fala** — joga bem em teclado e controle. A pausa não fecha no Voltar (`pushBack`). O pulo
  `.cf-jump` fica longe para 5–9 anos em celular (174 px do canto; limite 146/168): posicione com
  `right: calc(var(--edge-r) + 6px); bottom: calc(var(--edge-b) + var(--tc-jump-lift)); width/height:
  var(--tc-jump-size)` ou ponha a classe `tc-ergo-jump` no botão.

**Receita geral (jogo novo):** (1) use `createJoystick`/`createLook`/`bindButton`; (2) marque os botões do
HUD com `data-act="jump|primary|secondary|interact|inventory|drop|run|camera|pause"`; (3) telas por cima
do jogo com `role="dialog"` (ou `data-input-ctx="menu"`) e fechamento registrado em `pushBack`. Só se as
teclas nativas do jogo forem diferentes do padrão é preciso uma entrada em `src/ui/input/gamemap.ts`.

**fpkit:** `FpController` com colisor `isFree` agora contorna obstáculos redondos ou em diagonal (tronco,
pedra, caixa girada): quando os dois eixos batem ele acha a normal por amostragem e desliza pela tangente.
Parede reta de frente continua parando sem escorregar. Só o caso de mira EXATA no centro (menos de ~0,4°)
ainda para — qualquer desvio da mão já contorna.
