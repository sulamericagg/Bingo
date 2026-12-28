# Minijogos — biblioteca compartilhada (`src/minigames`)

Quebra-cabeças curtos (10–60 s) que qualquer jogo do Bloop World pode abrir por cima da tela:
abrir uma porta, destrancar um baú, consertar uma máquina. Hoje é usada pelo **Noites**
(baú da chave e cadeado da jaula no resgate dos bebês).

## API

```ts
import { openMinigame, pickMinigame, listMinigames } from '../../minigames';

const r = await openMinigame('fios', {
  seed: 1234,        // mesma semente + mesma dificuldade = mesmo desafio (online: todos veem igual)
  difficulty: 2,     // 1 = 5–6 anos · 2 = 7–9 anos · 3 = 10–15 anos
  host: wrapDoJogo,  // onde montar (padrão: document.body, tela cheia)
  say: (txt) => speak(txt), // voz do jogo que chamou: recebe UMA frase curta, já traduzida
  // theme: 'wood' | 'stone' | 'metal' | 'magic'   (padrão: escolhido pelo id)
  // canClose: false  → sem botão de fechar
  // demo: false      → não mostra a mãozinha de exemplo ao abrir
});
if (r.ok) abrirPorta();   // r = { id, ok, time (s), hints }
```

- `openMinigame(id, opts) → Promise<MinigameResult>`: resolve quando a criança **ganha** (`ok: true`)
  ou **fecha** (`ok: false`). Não existe perder: errar só treme e deixa tentar de novo.
  Um por vez (chamar com outro aberto devolve a mesma promessa).
- `pickMinigame(seed, skip?, only?) → id`: escolhe pela semente, sem repetir os de `skip`.
- `listMinigames() → { id, kind, name }[]`, `isMinigameOpen()`.
- O jogo que chama decide o que pausar. A biblioteca só captura a entrada enquanto está aberta
  (teclas em captura, `stopPropagation` nos toques, `data-touch-ignore` na raiz).

## Entrada (igual em todos)

| | |
|---|---|
| Toque / mouse | tocar, arrastar, segurar |
| Teclado | setas ou WASD movem a mãozinha (ou agem direto: girar, andar no labirinto) · `Tab` pula entre as peças · `Espaço`/`Enter` aperta e segura · `H` dica · `Esc` fecha |
| Controle | direcional/analógico = setas · `A` aperta · `B` fecha · `X`/`Y` dica |

Textos: nenhum na tela. A instrução é uma frase curta falada (`say`), a mãozinha mostra o gesto ao abrir
(dificuldades 1 e 2), e a dica (lâmpada) repete o próximo passo certo. Parado por alguns segundos, a dica
aparece sozinha. Som próprio sintetizado (`sfx.ts`) no barramento de efeitos do motor de áudio.

## As 16 mecânicas

Cada id é uma mecânica de verdade (regra e gesto próprios). O desafio muda com a semente e com a
dificuldade — isso é variação, não outro minijogo.

| id | gesto | o que muda com a dificuldade (1 → 3) | o que muda com a semente |
|---|---|---|---|
| `fios` | arrastar | 3 → 5 fios; no 3 as tomadas são cinza (só o símbolo) | cores, símbolos, ordem |
| `manivela` | girar | 2 → 4 voltas; no 2 e 3 o portão desce se parar | sentido da seta |
| `cofre` | girar com precisão | disco de 6 → 10 símbolos; sequência de 2 → 4 | símbolos e sequência |
| `canos` | tocar (girar peças) | grade 3×3 → 5×4; canos soltos de enfeite no 2 e 3 | caminho e rotações |
| `memoria` | tocar | 3 → 6 pares; no 1 mostra tudo no começo | símbolos e posições |
| `sequencia` | tocar (memória de ordem) | 3 → 5 luzes; rodadas de 2-3 → 3-4-5 | luzes e ordem |
| `chave` | arrastar (comparar formas) | 3 → 5 chaves; no 3 muda um dente só; 1 → 2 fechaduras | dentes e cores |
| `labirinto` | traçar | 6×4 → 10×6 | labirinto, saída e chegada |
| `trilho` | arrastar (lógica) | bandeja 4×4 → 6×6, solução de ~2 → ~6 jogadas | disposição dos blocos |
| `balanca` | arrastar (somar) | bolinhas para contar → números; 2 → 3 pesos | pesos e alvo |
| `pinos` | tempo | 3 → 5 pinos; ponteiro mais rápido, zona menor, inverte o sentido | posição das zonas |
| `esfregar` | esfregar | sujeira sai em 1 → 3 passadas | figura escondida |
| `pontos` | traçar em ordem | 4–6 → 12–16 pontos; sem pista pontilhada no 3 | figura, giro, ponto inicial |
| `luzes` | tocar (lógica) | fileira de 3 → grade 3×3; 1 → 4-5 toques | luzes acesas |
| `engrenagens` | arrastar (comparar tamanhos) | 1 → 3 eixos vazios; no 3 some o contorno do tamanho | tamanhos e posição dos eixos |
| `aneis` | tocar (girar para alinhar) | 2 → 4 anéis, 4 → 8 fatias; no 3 cada anel leva o de dentro junto | cores, símbolos e giros |

## Criar uma mecânica nova

1. `src/minigames/games/<id>.ts` exportando um `MechDef` (`id`, `kind`, `name`, `make()`).
   `make()` devolve um `Mech`: `init`, `draw`, e o que precisar de `update/down/move/up`.
   Tudo em coordenadas lógicas 1000×600; use `c.rng()` (nunca `Math.random`) para o desafio.
2. **Obrigatório** `hint(c)`: o próximo gesto que avança (`tap`/`drag`/`hold`/`wait`). É a mesma
   função que move a mãozinha da dica e que o teste automático segue para provar que dá para ganhar.
3. Teclado/controle: `snaps()` (peças onde a mãozinha pula) ou `key()` + `keyHint()` (setas agem direto).
4. Registrar em `index.ts` (lista `ALL` e a frase em `SAY`, com `t('mg.say.<id>', '…')`), traduzir.
5. `dev-minigames.html` (só no `vite` de desenvolvimento) para jogar; `node scripts/qa/minigames.mjs`.

## Teste automático

```
npx vite --port 5404 --strictPort &
QA_URL=http://127.0.0.1:5404/ node scripts/qa/minigames.mjs            # todos
QA_URL=http://127.0.0.1:5404/ MG_MODES=mouse MG_SEEDS=5 node scripts/qa/minigames.mjs fios trilho
```

Abre cada minijogo nas 3 dificuldades e resolve com eventos de verdade: mouse, toque (CDP), teclado
e, nas mecânicas de tecla direta, um controle simulado. Falha se alguma partida não fechar com `ok: true`
ou se aparecer erro no console.
