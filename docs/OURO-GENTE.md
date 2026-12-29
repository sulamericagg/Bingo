# Ouro Truck: gente realista. Onde está (29/12/2026)

Uso, arquivos e licenças: `docs/PESSOAS.md`. Fotos em `/tmp/claude-0/s/987691710419/scratchpad/gente/` (pasta temporária).

## Pronto e visto em foto
- **Tiozão**: rosto, corpo de frente e de costas, andando, sentado ao volante (`folha-tiozao.png`). 27.382 triângulos perto (a meta era 25 mil), 8.516 médio, 2.347 longe; 5 chamadas de desenho contando sombra e chão.
- **Braços na cabine** (`cab.ts`, `prova-cabine.png`): reto, 45 e 90 graus para cada lado, com recorte de cada pulso. 8.388 triângulos, 4.934 vértices, 1 malha, desenho de 1024. Dobra do pulso com a mão no aro: 18 graus reto, no máximo 25 numa volta de 200 graus para cada lado. Conta por quadro: 0,14 ms em média e 2,7 ms no pior quadro, no computador de teste carregado.
- Manga dobrada em qualquer camisa (`Cloth.roll`).
- Pacote refeito com as peças do elenco: 7,5 MB em `data/`.

## Falta
1. A equipe da Viagem ligar `CabArms` na cabine de verdade (`cockpit.socket()`), só depois do sim do coordenador.
2. Ver as peças do elenco no corpo (polo, camisetas, trabalho, macacão, jaqueta, paletó, blusa, saia, botas, cabelos) e pintar os óculos: nenhuma foi vista ainda.
3. Elenco: uns 24 motoristas PRONTOS para o jogador escolher, com identificador fixo, nome e retrato; lista com filtro que recebe o identificador do jogador, para o escolhido nunca aparecer como contratável. Mais secretária, mecânico, frentista, despachante, cliente. Gerador por semente só para os outros trabalhadores.
4. Retratos guardados e cena do menu, pelo contrato `cast` de `src/games/ouro/host.ts` da equipe Empresa (`me`, `player`, `driver`, `staff` devolvem um elemento quadrado).

## Defeitos conhecidos
- Com a mão no alto do aro (45 graus), o polegar às vezes fica um pouco solto em vez de deitar no aro.
- Olhando para baixo no limite, o xadrez do ombro aparece esticado.
- De perto, a ponta da mecha do bigode ainda aparece na lateral.

## Não testado
Celular real, tempo de quadro com placa de vídeo, luz da noite, dentro do jogo, volante esportivo e de madeira, build de produção.

Fotos: `npx vite --port 5377 --host 127.0.0.1 --strictPort` e, pela fila, `QA_URL=http://127.0.0.1:5377/ /home/user/pesado.sh node scripts/people/foto.mjs <saída> '<json>'`; com `"cab":1` fotografa a cabine de mentira.
