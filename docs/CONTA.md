# Conta do jogador, saves na nuvem e avisos

## 1. LEIA ANTES DE INSTALAR O APK NOVO (dono)

O APK novo é assinado com outra chave: o Android **não atualiza por cima** da v1.3.2. É preciso desinstalar, e
desinstalar apaga tudo o que o jogo guardou no aparelho. A v1.3.2 **não tem** saves na nuvem, e o backup do
Android também não devolve os dados a um app com outra assinatura.

**Quem tem progresso que importa: não desinstale ainda.** Para salvar o que dá:

1. Publique primeiro o servidor novo (o painel precisa do botão de resgate).
2. No app antigo, com internet, abra o jogo e espere uns 10 segundos no menu (moedas, gemas e recorde sobem).
3. Confira se o jogador tem um **@nome** e anote. Sem @nome, anote o apelido exato.
4. Se houver criações do Estúdio ou filmes importantes, use **Compartilhar/Exportar** neles.
5. Desinstale, instale o novo, e no painel (`/admin` → Jogadores → o jogador) toque em **Código de resgate**.
   Digite o código no app novo em **Já tenho conta → Código do Bloop**. Volta a mesma identidade.

### O que se perde ao desinstalar a v1.3.2?

"Volta" = volta com o código de resgate do painel. "Perde" = só existia no aparelho.

| Parte / jogo | Perde de vez | Volta com o resgate |
|---|---|---|
| **Perfil** | conquistas/selos, fichas, grupo de idade, ajustes, nomes das vagas | apelido, **@nome**, amigos, pedidos, bloqueados, cartão público |
| **Moedas, gemas, recorde** | o que mudou depois da última vez online | último valor enviado de moedas, gemas, recorde e partidas |
| **Compras** | — | o que o Google Play confirmar em "Restaurar compras" (sem anúncios, pacotes, skins pagas, Clube). Gemas compradas só como parte do saldo acima |
| **Skins, rastros, peças do avatar, melhorias, turbos** | tudo o que foi comprado com moedas/gemas/vídeos, o avatar montado, maquiagens salvas | só as skins pagas com dinheiro ou dadas por código/presente |
| **Passe, criaturas, missões, ingressos** | tudo (nível, itens, coleção, sequência diária) | — |
| **Casa e bichinho** | bichinho, horta, livro de receitas, móveis comprados na bolsa | a casa montada (desenho e bagunça) |
| Bloop Orbit | melhorias e missões | recorde |
| Tubo | recorde e profundidade | — |
| Rally | recorde, garagem | — |
| Bloop Tycoon | tudo | — |
| Garimpo Bruto | **as 3 vagas** (ouro, máquinas, mina) | — |
| Jangada Bloop | **as 3 vagas**, melhor dia | — |
| Noites do Acampamento | progresso, partida em andamento, veículos | — |
| Mundo Aberto / Floresta | **todos os mundos próprios**, construções, veículos desenhados | mundos em servidor online continuam no servidor |
| Bloop Pink | **3 lojas, 3 fábricas, 3 mercados** | — |
| Pouso Forçado | recorde, tutorial, alavancas | — |
| Cava & Fala | progresso, galeria | — |
| Desastres | melhor sequência, enciclopédia, dificuldade | — |
| Anomalias | noites, estrelas, fotos | — |
| Bloop Banda | estrelas, itens, músicas criadas | — |
| Lugar Certo | fases, estrelas, sequência diária | — |
| Pintou, Ganhou! | XP, álbum, recordes | — |
| Desenha e Vira! | galeria (até 40), ateliê, estrelas | — |
| Cozinha Maluca | dia, dinheiro, melhorias, estrelas da campanha | — |
| Monta & Leva | fases, engrenagens, projetos | — |
| Caça Bloop | tudo | — |
| Bloop Studio | **criações não publicadas** | as publicadas continuam na Loja, no nome dele |
| Bloop Cinema | **projetos e vozes gravadas** | os filmes enviados à TV Bloop |
| Campeonatos, ranking, Correio, códigos usados | — | tudo (é do servidor) |

Na **web/iPhone** nada precisa ser desinstalado: o progresso atual fica e sobe sozinho para a nuvem na
primeira vez que a versão nova abrir. O risco lá é outro: o Safari apaga os dados de sites não visitados por
7 dias. É por isso que a conta nova também usa um cookie do servidor (parte 3).

## 2. Inventário: onde cada coisa mora

Regra geral: **tudo ficava só no aparelho** (localStorage e IndexedDB). O servidor já tinha apenas: registro do
jogador (`player:<id>`: moedas, gemas, recorde, partidas), `@nome`, amizades, cartão, casa, ranking, Loja/TV,
campeonatos, códigos/presentes, compras reportadas (não verificadas) e mundos online.

### Vai para a nuvem

| Parte | Chaves do localStorage |
|---|---|
| Save principal (moedas, gemas, skins, avatar, passe, bichinho, criaturas, Tycoon, Rally…) | `bloop-orbit-save-v1` |
| Perfil e social | `bw-profile-v1`, `bloop-social-v1`, `bw-slotnames`, `bo-free`, `bo-loadout` |
| Maquiagem, casa | `bw-makeup-*`, `bloop-casa-ativ-v1`, `bw-home-own-v1`, `bw-home-earn`, `bw-h3-coach-v1` |
| Ajustes e introduções vistas | `bw-audio-mix`, `bw-narration`, `bw-paper-char`, `bo-lang`, `bw-intro*`, `bloop-intro-*`, `bo-intro-seen` |
| Garimpo | `bw-garimpo` (resumo das vagas), `bw-garimpo-0..2`, `bw-garimpo-rp-guest` |
| Jangada | `bw-jangada` |
| Noites | `noites-save`, `noites-run`, `noites-vehicles`, `noites-voice` |
| Mundo / Floresta | `bw-mundo-idx`, `bw-mundo-w:<id>`, `bw-floresta`, `bw-floresta-mundo`, `bloop.mveic.designs.v1` |
| Demais jogos | `bw-pink`, `bw-voo*`, `bw-cavafala`, `bw-cavafala-gal`, `bo-disaster*`, `bo-dz-pedia`, `bw-anomalias`, `bo-band`, `bw-lugar`, `bw-cor`, `bw-desenho`, `bw-cozinha`, `bw-montaleva`, `bo-tubo-*`, `bo-rally-tut`, `bw-caca` (sem os campos de lugar) |
| Studio e Cinema | IndexedDB `bloop-studio/mine`, `bloop-cinema/projects`; `bs-*`, `cin-*`, `bw-cin-*` |

### Nunca sai do aparelho

| O quê | Por quê |
|---|---|
| vozes gravadas do Cinema (`bloop-cinema/clips`), frases aprendidas do Cava & Fala | voz de criança |
| posições do Caça Bloop (`anchor`, `joyPos`, paradas) e o mapa (`bw-caca-osm`) | localização |
| `bo-player`, `bw-acc*` | identidade/credencial: tem o próprio caminho (parte 3) |
| qualidade gráfica, bateria, controles na tela, orientação | é do aparelho, não do jogador |
| filas, caches, miniaturas, contadores de anúncio | se refazem sozinhos |

## 3. Identidade do aparelho e recuperação

Nada de e-mail, senha ou nome real. Cada aparelho cria um segredo de 256 bits (`src/account/session.ts`) e o
guarda em três lugares; **qualquer um** traz a conta de volta:

| Lugar | Some quando… |
|---|---|
| localStorage `bw-acc` | Safari após 7 dias sem uso, "limpar dados" |
| IndexedDB `bw-account` | idem |
| cookie `bwacc` (HttpOnly, SameSite=Strict, 400 dias, emitido pelo Worker) | só ao limpar os cookies. Não existe no app Android |

O servidor (`server/account.ts`, Durable Object `AccountHub`) guarda só o hash do segredo e devolve um passe
assinado de 12 h. Depois que um id tem conta, **saber o id não basta**: `identityGuard` recusa (401) quem não
mostra o passe.

**Contas antigas** (só apelido) migram sozinhas na primeira abertura. Se alguém migrou antes com o id de outra
criança, o aparelho verdadeiro prova que é ele com a hora da primeira abertura e toma de volta (30 dias).

| Voltar por | Como | Proteção |
|---|---|---|
| **Minhas figuras** | 9 figuras entre 48 (≈ 50 bits) | PBKDF2 100 mil voltas; comparação em tempo constante |
| **Outro aparelho** | QR ou 6 figuras | 5 min, um uso só |
| **Código do Bloop** | 10 letras geradas no painel | 24 h, um uso só. O dono precisa ter certeza de quem está pedindo |
| **Tela de Início (iPhone)** | passagem automática no endereço/manifesto | 2 h, um uso só |

Limites: 8 erros por IP em 15 min, 30 por dia; 30 por hora por conjunto de figuras; se muita gente errar ao
mesmo tempo, os limites caem para 2 e 6. Acertar não gasta. Errar e não existir dão a mesma resposta.
Até 8 aparelhos por conta (sai o que está há mais tempo sem uso).

## 4. Saves na nuvem

Nenhum jogo sabe que isto existe: `src/account/sync.ts` percebe o que é gravado no aparelho, compacta (gzip) e
envia ~1 min depois ou ao ir para segundo plano. Jogo novo que salve em `bw-…` entra sozinho; para deixar uma
chave de fora, inclua em `DENY` (`src/account/keys.ts`).

- Cada chave tem versão. Envio com versão velha é recusado (`conflict`), nunca grava por cima.
- Baixar e juntar só acontece **antes** de o jogo abrir (`src/entry.ts`). Com um aparelho só, não espera a rede.
- Dois aparelhos: moedas somam o que cada um ganhou e gastou; listas se unem; estrelas ficam com a maior. Vaga ou
  mundo inteiro não se mistura: fica o mais avançado e **o outro vira cópia** (Minha conta → Cópias guardadas).
- Limites: 1,2 MB por chave já compactada, 16 MB por conta, 500 chaves, 6 cópias por chave.
- **Itens pagos**: o cofre (`server/vault.ts`) tira do save o que o servidor não reconhece como comprado ou dado
  pelo painel. Ele também limita as gemas. Moedas e gemas ganhas jogando continuam vindo do aparelho.

## 5. Avisos de convite

Desligados até o jogador ligar em **Minha conta → Avisos de convite**. Silêncio das 21h às 8h já vem ligado, e há
"Não perturbe hoje". O aviso leva só frase pronta + apelido.

**Navegador e iPhone (Web Push)** — sem as chaves, o botão nem aparece:

```
node scripts/gen-vapid.mjs                  # mostra o par; NÃO salve no repositório
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_SUBJECT       # opcional: https://endereço-do-site
```

No iPhone a Apple só permite avisos com o jogo na **Tela de Início** (iOS 16.4+); a tela mostra como fazer.

**Android nativo (Firebase)** — a camada está pronta e **desligada**. Para ligar:

1. Em console.firebase.google.com, crie um projeto e adicione um app Android com o mesmo `applicationId` de
   `android/app/build.gradle`.
2. Baixe `google-services.json` e ponha em `android/app/` (não envie ao repositório).
3. `npm install @capacitor/push-notifications` e `npx cap sync android`.
4. No Firebase: Configurações → Contas de serviço → Gerar nova chave privada. Guarde o conteúdo do arquivo com
   `npx wrangler secret put FCM_SERVICE_ACCOUNT` e apague o arquivo.
5. Gere o APK. O botão aparece sozinho quando o app e o servidor têm as duas partes.

## 6. Privacidade

Não pedimos nome real, e-mail, telefone, contatos nem localização. **Minha conta → Apagar minha conta e meus
dados** (segurar 3 s) apaga no servidor e no aparelho; o id apagado não pode ser reaproveitado. Apelidos já
gravados em campeonatos, salas de mundo ou bagunças da casa de amigos somem quando esses registros vencem.

## 7. Publicar

- `wrangler.jsonc`: bindings novos `ACCOUNTS` e `VAULT`, migration `v14-conta` (só acréscimo; vai com o deploy).
- Segredos, todos opcionais: `ACCOUNT_KEY` (assina os passes; sem ele o servidor sorteia uma e guarda; trocar
  derruba os passes, que se refazem sozinhos), `VAPID_*`, `FCM_SERVICE_ACCOUNT`.
- `PUSH_TEST_ORIGIN` é só dos testes. Nunca configure em produção.
- **Servidor primeiro, app depois.** O app novo funciona com o servidor antigo, só que sem conta.

## 8. Riscos conhecidos

- Grupo, festa, presença e partida (`squad.ts`, `party.ts`, `presence.ts`, `match.ts`) conferem o passe no hello
  (`helloOk`). Um id que ainda não tem conta (app v1.3.2) continua valendo só pelo id, até abrir a versão nova.
- Conta antiga cuja hora de primeira abertura não bate fica com quem abrir primeiro.
- Desligar um aparelho leva até 1 min para valer em tudo.
- As compras do Google Play continuam sem verificação no servidor.
- Quem abre um link `?ligar=` de outra pessoa num aparelho vazio entra na conta dela.

## 9. Testes

```
node scripts/test-merge.mjs                       # junção de saves e filtro de chaves
ONLY=conta node scripts/test-server.mjs           # conta, força bruta, cofre, avisos, apagar
npx vite build && node scripts/test-conta-e2e.mjs # navegador de verdade, porta 8809
```
