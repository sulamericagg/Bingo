# Caminhão com carroceria (não puxa carreta)

Vale para quem tem `look.bed` diferente de `'nada'`. Números em `src/3d/vehicle/kit/bedspec.ts`; desenho em `kit/bed.ts`. Ligado na viagem por `src/games/ouro/body.ts` e à venda na oficina (madeira 9 mil, prancha 12 mil, graneleiro 14 mil, caçamba 16 mil, baú 18 mil; Toco 280 por 38 mil).

## Física (Viagem)
- **Um corpo só.** Sem quinta roda e sem carreta: `Rig` com zero carretas (`tl.length = 0`), `coupled = false`, sem engate, sem "L" na manobra, sem pés de apoio, sem câmera de carreta. O modelo já sai sem quinta roda e com o quadro até z = −3,1.
- **Peso:** 9 t do caminhão + `tara` + carga de agora. Hoje `massT` só soma `loadT` se estiver engatado; aqui soma sempre. Carga = `tonsOn(look.bed, frete.t)` × quanto resta.
- **Onde pesa:** o centro da carga fica em z = `encaixe.at[2] − centro × len` e altura `encaixe.at[1] + alto` (encaixe = `sockets.carroceria`; sem ele, `[0, run.y + 0,32, 1,98]`, len 5,18). Quase tudo cai nos dois eixos de trás: aderência da tração usa essa carga no lugar dos 18 t da carreta.
- **Curva e freada:** entre-eixos `def.front − meio dos eixos de trás`; tomba mais cedo com `alto` maior (baú e sacaria). Vazio, a traseira fica leve e trava antes na chuva.
- **Batida:** a caixa do caminhão vai até z = −3,1 (o cavalo termina em −1,35).
- **Arqueado:** a carroceria inclina junto com o quadro, sozinha.

## Descarga
`kit.tip(k)`, `kit.gate(k)` e `kit.fill(k)`, todos de 0 a 1. Só anda com `tip` e `gate` em 0.
- `bascula` (caçamba): para, abre a tampa (`gate` 0→1 em 1 s), sobe (`tip` 0→1 em 6 s, 48 graus), a carga escorre a partir de `tip` 0,45 (`fill` 1→0), desce, fecha. Ré até a pilha antes de começar.
- `garfo` (madeira, graneleiro, baú): a empilhadeira tira por trás ou pelo lado. Porta do baú e guarda lateral ainda não abrem no modelo.
- `rampa` (prancha): `gate` 0→1 deita as rampas até o chão em 3 s; a máquina desce de ré; `fill(0)` some com ela do caminhão quando o jogo põe a própria.

## Frete que cabe (Empresa)
`fits(look.bed, frete.cargo)`; `tonsOn(look.bed, t)` diz quantas toneladas vão. Frete maior que a carroceria vai em parte e paga na mesma proporção.

| Carroceria | Leva | Até |
|---|---|---|
| madeira | tijolo, madeira, ração, adubo, café, motor | 14 t |
| cacamba | areia, brita, minério, adubo | 15 t |
| bau | ração, brinquedo, móvel, geladeira | 11 t |
| graneleiro | grãos, adubo, café, ração | 14 t |
| prancha | trator, tijolo, tubo, motor | 13 t |

Frio (leite, fruta, remédio), vidro, animais e as outras cargas com escolta pedem carreta. Frete que não cabe continua no mural: a viagem sai com a carreta da empresa, a carroceria fica no pátio, e o jogador é avisado (o Toco, que não puxa, vira um cavalo emprestado).
`amarrada`, `cheia`, `lonada` e `trator` são a mesma carroceria já carregada, ou com lona laranja: vender só as cinco e a lona como cor.
