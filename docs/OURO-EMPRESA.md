# Ouro Truck: telas da empresa (ramo wip/empresa)

Parado em 29/12 por limite de uso. "Falta" está na ordem combinada. "Lógica testada" = `node scripts/test-ouro.mjs`.

## Onde está cada coisa
- `src/games/ouro/company/market.ts`: mural vivo. É função só da hora e da cidade; servidor (`server/ouro-mural.ts`) e celular usam o mesmo código.
- `company/feed.ts` liga ao servidor (`/api/ouro/mural/<cidade>`); `company/room.ts` é a sala de espera; `company/online.ts` a aba Online.
- `company/staff.ts` (funcionários), `company/send.ts` (janela de mandar viagem), `company/crew.ts` (aba Empresa).
- `care.ts`: sujeira e multas (números e pagamento). `host.ts`: única porta para o que vem do Bloop World; `host-bloop.ts` a preenche. O aplicativo próprio usa só `host.ts`.
- Prova com 2 navegadores: `node scripts/dev/ouro-sala.mjs <pasta>`. Servidor do mural: `node scripts/test-ouro-mural.mjs`.

## Falta, nesta ordem
1. **Funcionários em segundo plano**: lógica pronta e testada (dobro do tempo, 1 motorista + 1 caminhão, hora gravada, relógio para trás, recibo). Falta ver a tela no navegador e o aviso num celular de verdade. Sem internet, relógio adiantado ainda rende.
2. **5 fretes mistos**: feito (2 grandes, média, pequena, bem pequena), lógica testada. Falta ver as animações de entrar e sair, e o botão de viagem aleatória. A rota do servidor só aceita cidades 0 a 23.
3. **Coleta dupla**: o frete tem `via` (lista de paradas: cidade, carga, reboques) em `freight.ts`, desligado por `STOPS_ON = false` até a estrada parar em cada cidade.
4. **Lavagem**: `src/3d/vehicle/custom/dirt.ts`, `company/jet.ts` e `company/wash.ts` escritos e ligados à Oficina, nunca abertos no navegador. Falta ligar `care.ts` ao pagamento (`pay()` em `game.ts`: gorjeta, sujeira por km, desconto de multa).
5. **Diagnóstico** (S10, S11): nada escrito. Proposta: `src/games/ouro/wear.ts` com o desgaste em `slot.fleet[i].wear`: motor, radiador, alternador, tanque e suspensão de 0 a 100, `freio[6]` e `pneu[6]` na ordem de `kit.wheels`, água e óleo de 0 a 1; a estrada chama `drain` e `brake` e lê `wearFx`. Temperatura fica na estrada, fora do save. O campo `cond` do caminhão sai quando isso entrar.
6. **Escritório**: `company/office3d.ts` tem a primeira versão. Falta crescer com salas e móveis comprados e gente trabalhando.

## Depois
- Juntar wip/viagem em f723456 (não o commit seguinte, do radar) e ligar a largada da sala ao comboio: hoje, em `game.ts`, cada um sai sozinho.
- Escolha do personagem (`cast.pick` em `host.ts`) e personagem ao lado do caminhão.
- Câmera mais perto do volante na Oficina; 10 volantes e paleta de cores (B7).
- Trocar os seletores antigos em `scripts/qa/toque.mjs`, `hud.mjs`, `input.mjs` e `scripts/dev/ouro-laco.mjs`: `.ot-take` virou `.oe-take` e `.oe-go`.
