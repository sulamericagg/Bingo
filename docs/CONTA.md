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
