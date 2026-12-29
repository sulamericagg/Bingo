# Ouro Truck, o aplicativo

O mesmo jogo sai em dois aplicativos, do mesmo código:

| | Dentro do Bloop World | Aplicativo próprio |
|---|---|---|
| Nome e pacote | Bloop World, `com.teamross.bloopworld` | Ouro Truck, `com.teamross.ourotruck` |
| O que é | demonstração | jogo completo (o Brasil inteiro, carreira) |
| Começa em | lobby do Bloop World | abertura da TEAM Ross e menu com 3 vagas |
| Internet | usa | não precisa |
| Posição do aparelho | conforme o jogo | só deitado |
| Moedas, amigos, passe, anúncio | sim | não |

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

Outros comandos: `npm run ouro:dev` abre no navegador; `npm run ouro:arte` refaz ícone, abertura e foto do menu a partir do caminhão do jogo.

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

## Provar que funciona sem internet

```
APP=ouro BLOOP_TESTE=1 npx vite build
node scripts/ouro-app/telas.mjs <pasta>          # abertura, menu, ajustes, idiomas, empresa
node --import ./scripts/ouro-app/aviao.mjs scripts/dev/ouro-viagem.mjs <pasta> http://ouro.local/    # viagem inteira
```

O navegador do teste abre desligado da rede. Qualquer pedido para fora é recusado, aparece na lista e reprova o teste. O teste também anota tudo o que o jogo escreve em texturas e reprova se aparecer "Bloop" num adesivo.

## O que ainda não existe no aplicativo

- Comboio e aba Online: escondidos até haver servidor e identidade próprios.
- Mapa do Brasil e personagens realistas: entram por `src/ouro-app`.
- Música do menu e rádio: dependem da equipe de som.
- Cerca de 200 textos do jogo ainda aparecem em português nos outros idiomas (as equipes Empresa e Viagem traduzem os seus).

## O que falta para a loja

Nada foi publicado. Antes de publicar:

1. **Política de privacidade** própria, num endereço público. A do Bloop World fala de coisas que este aplicativo não tem.
2. **Segurança dos dados** (formulário da Play): hoje a resposta é "não coleta nem compartilha". Muda se entrar online ou anúncio.
3. **Idade**: responder ao questionário de classificação e escolher o público. Se incluir menores de 13 anos, valem as regras da Play para famílias, inclusive para anúncios.
4. **Anúncios**: desligados. Se quiser ligar, é preciso criar o aplicativo no AdMob com identificadores próprios; os do Bloop World não servem.
5. **Ficha**: descrição curta e longa, imagem de destaque de 1024 x 500, prints do jogo. O ícone de 512 está em `src/ouro-app/arte/loja/icone-512.png`.
6. **Arquivo AAB**: a Play pede AAB, não APK. `npm run ouro:apk -- --loja` gera os dois em `release/`, já assinados.
7. **Conta de desenvolvedor**: conta pessoal nova na Play pode ter de fazer teste fechado antes de publicar. Conferir na conta.
8. **Aparelho de verdade**: abrir em pelo menos um celular fraco e um bom.
