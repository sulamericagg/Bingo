# Ouro Truck: gente realista. Onde parou (29/12/2026)

Etapa 1 (corpo e tiozão) **em andamento, não aprovada**. Uso, arquivos e licenças: `docs/PESSOAS.md`.

## Pronto e visto em foto
- Módulo `src/3d/people`: corpo, rosto, pele, olhos, mãos de cinco dedos, roupa, boné e bigode nossos, 59 ossos, três níveis de detalhe.
- Tiozão carregando na vitrine `dev-gente.html`. Única foto útil: `/tmp/claude-0/s/987691710419/scratchpad/gente/a1.png` (rosto de frente, três quartos e corpo). É rascunho, não é a folha pedida, e é de antes das correções abaixo.
- Medido nessa foto: 27.619 triângulos perto (meta 25 mil), 8.469 médio, 2.410 longe; 5 chamadas de desenho contando a sombra; cerca de 0,8 s para montar no navegador de teste. Dados: 4,4 MB.

## Escrito, passa no tsc, mas NUNCA visto rodando
- `pose.ts` e `motion.ts`: todos os movimentos (parado, cintura, andar, sentar, dirigir, acenar, falar, celular, digitar), piscar, olhar e fala.
- Correções da crítica da foto: boné mais justo e bordado sem esticar, bigode mais cheio e macio, avesso da gola, mais barriga.
- `scripts/people/recipes.py`: corte de triângulos (mão, sapato, dente, boca) e as peças do elenco (polo, camisetas, trabalho, macacão, jaqueta, paletó, blusa, saia, botas, óculos, oito cabelos). O pacote **não foi refeito** com isso: `data/` ainda é o anterior, só com a roupa do tiozão.
- Ao refazer, somar em `docs/PESSOAS.md` os pacotes CC0 novos: shirts01, shoes01, glasses01, hair01. O código ainda não tem os nomes dessas imagens (`FOTO` em `paint.ts`) nem pinta os óculos.

## Defeitos conhecidos
- Risco claro na testa, embaixo da aba; olhar meio triste; brilho da pele ainda puxando para o couro.
- Pulso: o dono reclamou de pulso quebrado na direção. Ao ver `dirigir`, olhar primeiro o punho e o antebraço.

## Próximo passo
1. `npx vite --port 5377 --host 127.0.0.1 --strictPort` e, pela fila, `QA_URL=http://127.0.0.1:5377/ /home/user/pesado.sh node scripts/people/foto.mjs <saída> '<json>'` (a fila estava com umas 15 tarefas; rodar em segundo plano).
2. Corrigir e montar a folha do tiozão: frente, três quartos, lado, costas, corpo inteiro, rosto de perto. **Mandar antes do elenco.**
3. Conferir os movimentos em sequência de quadros.
4. Elenco: uns 24 motoristas PRONTOS para o jogador escolher, com identificador fixo, nome e retrato; lista com filtro que recebe o identificador do jogador, para o escolhido nunca aparecer como contratável. Mais secretária, mecânico, frentista, despachante, cliente. Gerador por semente só para os outros trabalhadores.
5. Retratos guardados e cena do menu, pelo contrato `cast` de `src/games/ouro/host.ts` da equipe Empresa (`me`, `player`, `driver`, `staff` devolvem um elemento quadrado). Ainda não falei com essa equipe.

Fontes baixadas (podem sumir): `/tmp/claude-0/s/987691710419/scratchpad/mh`. Como baixar de novo: `docs/PESSOAS.md`.

Não testado: celular real, medida de quadro, luz da noite, dentro do jogo, build de produção.
