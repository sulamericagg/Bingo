# Vôlei Bloop

Jogo de vôlei original do Bloop World. Código em `src/games/volei/`, textos `volei.*`, id do jogo `volei`.

| Parte | Arquivo |
|---|---|
| Física da bola (arrasto, giro/Magnus, rede, fita, paredes) | `sim/ball.ts` |
| Partida: regras, toques, saque, bloqueio, mergulho, ajuda por idade | `sim/match.ts` (`DIFFS`) |
| Robôs (rivais e Ajudantes) | `sim/bot.ts` |
| Atleta de papel com esqueleto | `athlete.ts` |
| Cenários (49 + quintal do treino) | `arena/venues.ts` (dados), `arena/arena.ts`, `props.ts`, `floors.ts`, `airfx.ts` |
| **Céu, luz, neblina e materiais: ponto único** | `arena/look.ts` |
| Câmeras, marcador de queda, rastro, replay | `view.ts` |
| Partida na tela (som, HUD, comandos) | `play.ts`, `hud.ts`, `input.ts` |
| Casa do treinador, painéis, treinos | `house.ts`, `panels.ts`, `training.ts` |
| Save (3 vagas), temporada, medalhas | `save.ts` |
| Menu e fluxo | `game.ts`; abertura em `intro/cinematic.ts` |
| Ranking | `rank.ts` → `/api/score` e `/api/leaderboard` com `game=volei` |

## Como se joga
Direcional anda (e mira). O botão grande muda sozinho: **Sacar → Passe → Atacar**. Botões menores: Levantar, Bloqueio,
Peixinho (e Pular no difícil). Saque: segure, solte no verde; três tipos (por baixo, por cima, viagem).
Teclado: WASD, J/Espaço/clique = ação, K/clique direito = levantar, L = bloqueio, Shift = peixinho, 1‑2‑3 = saque, C = câmera, P = pausa.
Controle: A/B/X/Y/RB, Select = câmera, Start = pausa.

Ajuda por dificuldade (`DIFFS`): fácil = bola lenta, o Bloop dá passinhos até a bola, toca sozinho se a criança não apertar,
corre e pula sozinho na cortada; normal = metade disso; difícil = nada. Com a bola levantada, no fácil e no normal o
Bloop se posiciona sozinho e o direcional serve só para mirar.

## Sozinho e Ajudantes
Ajudantes vêm **desligados**: a partida é 1×1 contra o rival escolhido. Ligar N Ajudantes faz os dois times terem N+1
(1×1, 2×2, 3×3, 6×6 e o que houver no meio). Usa `src/ui/ajudantes.ts`.

## Temporada
6 divisões × 5 rodadas. Os 2 primeiros sobem; no Mundo, só o 1º é campeão. Medalhas compram força, salto, corrida
(efeito real na simulação), uniformes e bolas (cada bola muda peso, quique e arrasto). Cada divisão abre quadras.

## Mexer sem quebrar
- A simulação é **determinística** (passo de 1/60 s, sorteio próprio `m.rnd()`): nada de `Math.random`, `Date` ou três.js em `sim/`.
- Quem anda é o passo do atleta: o pé de apoio fica preso ao chão até a troca.
- `node scripts/dev/volei-sim.mjs [N]`: robô × robô, criança simulada, lockstep e foto do estado.
- `node scripts/dev/volei-play.mjs --diff 0 --shots`: joga uma partida inteira pelo toque (Playwright).
- `?debug`: `window.__volei` (`quick`, `drill`, `openHouse`, `intro`…); `?vbtier=0..3` força a qualidade.

## Módulo gráfico (`src/3d/gfx`)
Só `arena/look.ts` cria sol, céu, neblina e materiais (`solid`, `glow`, `textured`), e só `look.render()` desenha.
A interface `Look` já tem a forma do `createEnvironment` (`sun, hemi, update, render, setCamera, dispose`).
Para ligar: trocar o corpo de `createLook` pelo ambiente novo, traduzindo `hour`, `weather`, `ground`, `sky` e `indoor`,
e preencher `paper` (cor que multiplica os personagens, que não recebem luz). Usam `createLook`: `view.ts`, `house.ts`, `intro/cinematic.ts`.

## Online
**Estado: a partida está pronta para ser ligada, mas não há sala.** O jogo não está em `registerPartyGame` e não há botão de
amigos no menu, para não prometer o que não funciona. A conversa entre aparelhos já existe em `lockstep.ts`: só os comandos
viajam (≈1,3 KB/s por pessoa) e todos simulam a mesma partida.

Passos para ligar (junto com `docs/ONLINE.md`):

1. **Elenco igual para todos.** O líder manda uma vez: `players` (ordem fixa; `ctl: 'human'` para pessoas, `'bot'` para
   Ajudantes), visual e uniforme de cada um, quadra, bola, `diff`, `to`, `sets` e `seed`.
2. **Abrir a tela** com o elenco:
   ```ts
   const play = new Play(root, { ...setup, net: { players, defs, me: meuIndice, names, colors } });
   const ls = new Lockstep({ match: play.m, me: meuIndice, host: souLider, send: (m) => sala.send(m) });
   sala.onMessage = (m) => ls.receive(m);
   play.drive = (dt, cmd) => void ls.advance(dt, cmd);
   ```
   `me` pode ser de qualquer time: câmera, comandos, placar final e festa já seguem o lado de cada um. Com `net`, pausa e
   replay não param o relógio.
3. **Começar junto**: `startTogether(...)` antes de criar o `Play`.
4. **Alguém caiu**: o líder chama `ls.drop(i)` e o jogador vira Ajudante no mesmo passo em todos. `ls.stall > 0.4` → mostrar "esperando".
5. **Alguém voltou**: `ls.receive({ t: 'r' })` no líder devolve a foto do estado (≈2,7 KB).
6. **Servidor**: basta um relé que entregue as mensagens de cada pessoa em ordem (`src/party/relay.ts`); não precisa de Durable Object novo.
7. Só então registrar `registerPartyGame('volei', { mode: 'room', start: 'self' })`.

Diferenças entre aparelhos são conferidas a cada segundo; quem divergir recebe a foto do líder.
