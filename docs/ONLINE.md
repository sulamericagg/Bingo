# Online padrão — grupo, começar junto, votos, voltar, conversar

Um jeito só de jogar com amigos em todos os jogos. Quase tudo já vem de graça para quem usa o hub e o `partySeat`;
este guia diz o que é automático e o que cada jogo ainda precisa ligar.

| Peça | Arquivo | Vem de graça? |
|---|---|---|
| Tela "todos prontos?" + 3‑2‑1 no relógio do servidor + abertura junto + pular por maioria | `src/party/start.ts` | sim, ao abrir o jogo pelo grupo |
| Só o líder aperta jogar; os outros veem as escolhas ao vivo e votam | `ui/startmenu` com `live: true` + `src/party/live-picks.ts` | **1 linha** + esperar o líder |
| Botão de convidar no canto, balões de fala, rodinha de conexão | `src/party/hud.ts` | sim |
| Painel Turma / Falar / Chamar | `src/party/online-panel.ts` | sim |
| "Voltar para a partida" no hub | `src/party/back-card.ts`, `rejoin.ts` | o cartão sim; **devolver os itens é do jogo** |
| Reconexão com espera crescente | `src/party/backoff.ts` | grupo, partida, presença e duelo sim; sala própria do jogo não |
| Os amigos na abertura 3D | `src/3d/cine/crew3d.ts` (`crewFor`) ou `introCrew()` | não |

Servidor: `server/match.ts`, Durable Object `MatchRoom` (`GET /api/match/<jogo>/<sala>`, WebSocket; migração `v15-match`).
Guarda quem está, quem está pronto, as escolhas do líder, os votos e as coisas de cada um por ~10 min.

## Adotar em um jogo

### 1. Menu do líder ao vivo
```ts
startMenu(root, { game: 'meu-jogo', live: true, ... });
```
Com isso os cartões, dificuldades e o JOGAR do líder aparecem para os outros, que tocam para votar. O jogo só precisa:
no **líder**, começar a partida depois do JOGAR; nos **outros**, não abrir a sala antes disso.
Exemplos: `cozinha/game.ts`, `noites/game.ts` (`groupMenu`), `pink/game.ts`.

### 2. Contagem do próprio jogo
Sem nada, o hub conta 3‑2‑1 quando o jogo abre. Se a partida só começa depois do menu:
```ts
registerPartyGame('meu-jogo', { mode: 'room', start: 'self' });       // register.ts
const go = await startTogether({ match, game: 'meu-jogo', key: 'fase-3', title, load: () => montar(), intro: () => filme() });
if (go.late) { /* cheguei depois: entra andando */ }
```
`key` é igual para todos e diferente a cada partida. Quem demora mais que `max` (25 s) não segura ninguém.
`match` vem de `await whenMatch('meu-jogo')` (null = sozinho, servidor antigo ou sem rede: comece como sempre).
O relógio do jogo só anda depois que `startTogether` termina.

### 3. Voltar com as mesmas coisas
```ts
const rj = rejoinState<Meu>('meu-jogo', { collect: () => jogo && { x, z, mochila } });   // até ~23 KB
if (rj.saved) jogo.restore(rj.saved);
// ao sair: rj.flush(); rj.stop();      acabou a partida: rj.clear()
```
Cuidado com itens **em dobro**: se o jogo larga a mochila de quem sai no chão ou no baú, não largue enquanto o lugar
estiver guardado (Noites: `sim.removePlayer(id, true)`; vai para o baú só depois de 10 min).

### 4. Sala própria: reconectar
```ts
const retry = makeRetry(() => abrirDeNovo(), { giveUpMs: 10 * 60_000, giveUp: () => sair() });
dropOnOffline(ws);                                   // o Wi‑Fi caiu: percebe na hora
ws.onclose = () => { linkState(t('on.lost', 'Voltando…')); retry.next(); };
// conectou: retry.ok(); linkState('')
```
No servidor, a conexão velha do mesmo id deve perder o `attachment` **antes** do `close`, senão a volta parece uma saída.
Relé simples com dono fixo (o mundo é o save dele): use `openOwned` de `src/party/relay.ts`.

### 5. Se o anfitrião cair
- **Migra**: Cozinha (outro aparelho assume a simulação), Mundo (o servidor escolhe outro anfitrião), jogos de presença.
- **Espera ele voltar** (até 10 min, com a rodinha no botão): Noites e Pink. O acampamento e a loja vivem no aparelho do dono.

### 6. Abertura com a turma
3D: `const crew = crewFor(heroi)` e `crew.update(...)` a cada quadro. Se o filme já tem figurantes, troque o visual deles
por `introCrew()` (Noites). Os outros aparecem com o Bloop deles.

### 7. Canto do botão
O botão procura sozinho uma borda livre. Se o jogo precisar fixar: `setPillSpot('meu-jogo', 'tr')`.
Não crie outro botão de convidar, chat ou lista de jogadores: abra o painel com `openOnlinePanel({ tab: 'call', game })`.

## Conversa: regras
Frases prontas e figurinhas para todos. Texto livre só dentro do **grupo** e só para quem já podia
(`canTypeFree()`), com o mesmo filtro do chat. Nada de texto livre com desconhecidos.

## Situação por jogo
"Junto" = tela de prontos + contagem. O botão no canto e o painel valem para todos.

| Jogo | Junto | Menu do líder ao vivo | Voltar com itens | Reconecta | Anfitrião cai |
|---|---|---|---|---|---|
| Cozinha | próprio, por turno | sim | sim | sim | outro assume |
| Pink | próprio | sim | sim | sim | espera o dono |
| Noites | próprio | sim | sim | sim | espera o dono |
| Mundo | tela de prontos (sem contagem: cai na lista de servidores) | lista de servidores (já seguia o líder) | sim (mochila por servidor) | sim | outro assume |
| Cor, Lugar, Tubo, Desenho, Monta & Leva | hub + contagem do duelo | falta | não se aplica (rodada curta) | sim | outro assume |
| Rally, Banda, Tycoon | hub | falta | falta | sim (presença) | não se aplica |
| Floresta | hub | falta | falta | presença sim | — |
| Desastre | hub | falta | falta | sim (presença) | não se aplica |
| Garimpo, Voo, Cava & Fala, Jangada | hub | falta | falta | **falta** (sala própria) | como já era |
| Caça, Studio, Cinema | hub | falta | falta | grupo | não se aplica |

## Apps antigos
Quem não manda a versão do online (`v`) no grupo não conhece estas telas: ninguém espera por ele, e ele entra pelo
caminho antigo. Se o servidor não tiver `/api/match`, o app novo também cai no caminho antigo.

## Testes
```
npx vite build && node scripts/qa/online-junto.mjs                       # 3 jogadores: inicio,votos,cozinha,pink,painel,cantos
QA_N=2 node scripts/qa/online-junto.mjs duelo,mundo,noites                # 2 jogadores
QA_GAMES=rally,band node scripts/qa/online-junto.mjs cantos               # só o botão no canto, nos jogos escolhidos
npm run test:server
```
Com `?debug`: `__sync` (largadas), `__pill()` (onde o botão ficou), `__online`.
