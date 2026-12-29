# Ouro Truck: adesivos e skins

## O que existe
- **Editor** na Oficina (botão da folha de adesivo). Texto, 64 emojis, 44 adesivos, 20 formas, 16 faixas, 16 texturas, 8 degradês, 12 letras, 8 tintas, 12 pacotes prontos.
- **Peças:** para-barro (par ou faixa inteira), laterais e traseira da carreta, portas, capô (só no Bicudo) e faixa do para-brisa.
  Caminhão com baú próprio marca `bauE`, `bauD` e `bauT` com `spot()` (`src/3d/vehicle/kit/parts.ts`) e o editor já mostra.
- **Formato:** `src/3d/vehicle/skin/data.ts`. Um texto curto (pacote inteiro: uns 250 sinais; teto 2400) no campo `skin` da aparência. Vai no save, na rede e na troca.
  Listas numeradas **só crescem no fim**: mudar a ordem muda o caminhão de quem já montou.
- **Troca com amigo:** botão Trocar, copia e cola um código que começa com `OT`. Sem servidor.
- **Segurança:** `skin/guard.ts`. O texto passa pelo filtro ao escrever, ao gravar, ao colar código e ao chegar pela rede. Reprovado: a peça aparece sem os textos.
  Telefone, link e rede social não passam, nem repartidos em pedaços.
- Testes: `node scripts/test-adesivos.mjs`. Fotos: `scripts/dev/adesivos-fotos.mjs` (biblioteca e caminhão) e `scripts/dev/ouro-empresa.mjs` (editor no jogo).

## Proposta para depois: loja de adesivos dos jogadores (nada disso está feito)
1. **Publicar.** Botão no editor manda o código e um nome escolhido numa lista (sem texto livre). O servidor confere tudo de novo com o mesmo `guard.ts` e guarda só o código, nunca imagem.
2. **Código curto.** Cada publicação ganha 6 letras (`K7M2PX`), fáceis de ditar. O código longo de hoje continua valendo sem internet.
3. **Aprovação.** Nada aparece para todos antes de alguém aprovar. Só com desenho e frase pronta: aprovação automática. Com texto livre: fila com a foto da peça.
4. **Denunciar.** Botão em cada skin e no caminhão visto no comboio. Três denúncias de pessoas diferentes escondem até alguém olhar. Quem denuncia deixa de ver na hora.
5. **Preço.** Moeda do jogo, com teto; parte vai para quem criou. Sem dinheiro de verdade entre jogadores: há crianças jogando, e isso traz regra de loja, imposto e golpe.
6. **Vitrine.** Mais usados da semana, novos e dos amigos. Sem comentário e sem perfil público.
7. **Marcas.** Aviso ao publicar e regra de remoção para nome, marca, time ou personagem de outros.
8. **Limites.** 5 publicações por dia e 50 por pessoa; conta nova espera um dia.

O que decidir antes: quem aprova a fila, se vale moeda do jogo e se o autor aparece pelo nome.
