# Ouro Truck, o aplicativo

O mesmo jogo sai em dois aplicativos, do mesmo código:

| | Dentro do Bloop World | Aplicativo próprio |
|---|---|---|
| Nome e pacote | Bloop World, `com.teamross.bloopworld` | Ouro Truck, `com.teamross.ourotruck` |
| O que é | demonstração | jogo completo (o Brasil inteiro, carreira) |
| Começa em | lobby do Bloop World | abertura da TEAM Ross e menu com 3 vagas |
| Internet | usa | não precisa; só o comboio e os ajustes à distância usam |
| Posição do aparelho | conforme o jogo | só deitado |
| Moedas, amigos, passe, anúncio | sim | não (comboio por código, sim) |

## Gerar o APK

```
npm run ouro:apk              # teste: dinheiro cheio
npm run ouro:apk -- --loja    # sem dinheiro cheio
```

Refazer o APK quando outra equipe entregar:

```
cd /home/user/wt-ouroapp
git merge wip/viagem            # ou wip/empresa, wip/gente, wip/brasil, wip/som, origin/wip/principal
# aumente "versao" e "codigo" em src/ouro-app/versao.json
npm run ouro:apk
```

Um comando faz tudo: monta o jogo, atualiza o projeto Android, gera, assina e confere pacote, nome, versão, assinatura e permissões. O arquivo sai em `release/`. A chave de assinatura é a mesma do Bloop World (`android/keystore.properties`, fora do repositório; `KEYSTORE_PROPS=/caminho` aponta para outro lugar).

Outros comandos: `npm run ouro:dev` abre no navegador; `npm run ouro:arte` refaz ícone, logo e foto do menu a partir do jogo.

**Versão nova:** mude `versao` e aumente `codigo` em `src/ouro-app/versao.json`. É o único lugar.

## Como os dois se separam

A chave é a variável `APP=ouro`.

- `src/games/ouro`: o jogo, igual nos dois.
- `src/ouro-app`: só do aplicativo. Entrada (`main.ts`), abertura, ajustes, fontes e arte.
- `src/ouro-app/troca`: no build do aplicativo, estes arquivos entram no lugar dos do Bloop World (menu de início, gravação, moedas, amigos, anúncio). A lista está em `scripts/ouro-app/vite.ts`.
- `conteudo.ts`: quanto conteúdo vai. `src/games/ouro/conteudo.ts` é a demonstração; `src/ouro-app/troca/conteudo.ts` é o completo. Mapa do Brasil, elenco e o que mais for só do completo moram em `src/ouro-app` e entram por aqui.
- `android-ouro`: projeto Android próprio. O do Bloop World (`android`) não muda.

Duas travas fazem o build falhar:

- no aplicativo, se entrar lobby, carteira, grupo, passe, outro jogo ou a palavra "Bloop";
- no Bloop World, se entrar qualquer arquivo de `src/ouro-app`.

Textos só do aplicativo usam a chave `otapp.` e ficam fora do pacote do Bloop World.

Nos dois lados os adesivos das máquinas são os mesmos desenhos; no aplicativo o build troca o letreiro "Bloop" por "Ross" e o rosto no miolo da engrenagem por um R.

## Abertura e carregamento

`abertura.ts` toca o filme de 7 s (`logo/cena.ts`: TEAM ROSS pintado na pista, as letras sobem, entra a logo de `logo/logo3d.ts`). Um toque pula. Se o aparelho não conseguir montar o filme em 6 s, ele é pulado, e nas próximas vezes desta versão nem tenta. `carrega.ts` é a tela de carregamento; o ponteiro segue o progresso de verdade. `scripts/ouro-app/tempo.mjs` mede os tempos.

## Servidor: comboio e ajustes à distância

O endereço fica em `servidor` no `versao.json` (`OURO_API` troca no teste). O aplicativo pede `GET /api/ouro/config` ao abrir, com limite de 3 s. **Sem resposta, o botão Comboio não aparece** e o jogo segue sozinho com a última cópia guardada ou os valores de fábrica.

**Comboio** (`src/ouro-app/comboio.ts`, `servidor.ts`; regras em `src/games/ouro/convoy.ts`): até 6 pessoas por código de 5 letras, em `/api/ouro/rota/<CÓDIGO>`. Não há conversa escrita; o servidor filtra o apelido e os textos do caminhão. Não há cadastro: um segredo sorteado fica no aparelho e cada sala vê um número diferente. Quem perde a rede continua dirigindo; na volta manda o caminho do último minuto e os outros o veem refazer a pista. Depois de 1 minuto sem voltar, o caminhão some.

O que vai para o servidor: apelido, número de visitante da sala, aparência do caminhão, posição e frete. A sala é apagada quando acaba.

**Ajustes** (`src/games/ouro/remoto.ts`, o mesmo arquivo nos dois lados; cada campo é conferido e limitado):

| Campo | O que faz | Limites |
|---|---|---|
| `online` | liga o comboio | sim ou não |
| `transito` | carros na pista, 1 = normal | 0,3 a 1,5 |
| `frete` | quanto o frete paga, 1 = normal | 0,5 a 3 |
| `efeito` | brilho e borda escura, 1 = normal | 0 a 1,5 |
| `aviso` | recado no menu: `{ "id": "a1", "texto": "..." }` | 160 letras |
| `minimo` | `codigo` mais antigo aceito; abaixo dele o menu pede para atualizar e o comboio some | número |
| `evento`, `sinistro` | **ainda sem efeito**: os acontecimentos da estrada não entram nesta versão | |

Para mudar: `PUT /api/admin/ouro/config` com a sessão do painel e o JSON inteiro (campo que falta volta ao de fábrica). Ainda não há tela no painel. Leva cerca de 1 minuto para valer e o aplicativo lê ao abrir.

Prova com dois aparelhos no servidor local:

```
OURO_API=http://127.0.0.1:8991 APP=ouro BLOOP_TESTE=1 npx vite build --outDir /tmp/dist-comboio
node scripts/ouro-app/comboio.mjs <pasta> /tmp/dist-comboio
```

## Vídeo com prêmio

Pronto em `src/ouro-app/video.ts` e desligado. Para ligar: o bloco de vídeo com prêmio em `video` no `versao.json`, o plugin `@capacitor-community/admob` no projeto `android-ouro` e o ID do aplicativo do AdMob no manifesto dele (sem o ID o aplicativo fecha ao abrir); tire também a trava de `admob` no `apk.sh`. Nunca foi testado com anúncio de verdade.

## Provar que funciona sem internet

```
APP=ouro BLOOP_TESTE=1 npx vite build
node scripts/ouro-app/telas.mjs <pasta>          # abertura, menu, ajustes, idiomas, empresa
node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-viagem.mjs <pasta> http://ouro.local/    # viagem inteira
```

O navegador do teste abre desligado da rede. Qualquer pedido para fora é recusado, aparece na lista e reprova o teste. O teste também anota tudo o que o jogo escreve em texturas e reprova se aparecer "Bloop" num adesivo.

## O que ainda não existe no aplicativo

- Aba Online (mural de fretes entre jogadores): escondida. O mural do servidor é calculado para as 24 cidades da demonstração, não para o mapa do Brasil.
- Conta com e-mail e senha: não existe. A conta do servidor do Bloop World usa figuras de recuperação, sem e-mail, e guarda a carteira de lá.
- Presente por código: o do servidor entrega prêmios do Bloop World (moedas e gemas de lá), que não existem aqui.
- Mapa do Brasil e personagens realistas: entram por `src/ouro-app`.
- Música do menu e rádio: dependem da equipe de som.
- Cerca de 200 textos do jogo ainda aparecem em português nos outros idiomas (as equipes Empresa e Viagem traduzem os seus).

## O que falta para a loja

Nada foi publicado. Antes de publicar:

1. **Política de privacidade** própria, num endereço público. A do Bloop World fala de coisas que este aplicativo não tem.
2. **Segurança dos dados** (formulário da Play): com o comboio no ar, declare apelido, identificador da sala e dados do jogo, usados só para o jogo funcionar e não guardados. Muda de novo se entrar anúncio.
3. **Idade**: responder ao questionário de classificação e escolher o público. Se incluir menores de 13 anos, valem as regras da Play para famílias, inclusive para anúncios.
4. **Anúncios**: desligados. Se quiser ligar, é preciso criar o aplicativo no AdMob com identificadores próprios; os do Bloop World não servem.
5. **Ficha**: descrição curta e longa, imagem de destaque de 1024 x 500, prints do jogo. O ícone de 512 está em `src/ouro-app/arte/loja/icone-512.png`.
6. **Arquivo AAB**: a Play pede AAB, não APK. `npm run ouro:apk -- --loja` gera os dois em `release/`, já assinados.
7. **Conta de desenvolvedor**: conta pessoal nova na Play pode ter de fazer teste fechado antes de publicar. Conferir na conta.
8. **Aparelho de verdade**: abrir em pelo menos um celular fraco e um bom.
