# Modelos 3D: onde parou (29/12)

Ramo `wip/modelos`. Fotos: `node scripts/dev/vitrine-shots.mjs <pasta> grupo:id` e `node scripts/dev/ouro-shots.mjs <pasta> vista@js`, sempre pela fila.

## Pronto, com foto conferida na vitrine (nada testado em aparelho)
- Carros da estrada: placa própria em cada um, interior, vidro escuro de longe, para-choque (`fef3c7e`). Janela da picape corrigida (`221ee07`).
- Jangada: baú, purificador, fogueira 1 a 3, vela e bancada em `src/games/jangada/props.ts` (`221ee07`). Falta o barco usar (agente raft).
- Cargas do Ouro Truck e carros de escolta (`2e982e0`).

## Escrito e compilando, SEM nenhuma foto ainda
- Volantes: dez em `custom/steer.ts` (`STEERS`). Falta a folha dos dez na cabine e a contagem de triângulos.
- Pintura: acabamento por peça, cor de porta, tapete e raios, segunda cor no reflexo (`flip`, `flipK`, `inFlip`, `inFlipK`, `*Fin` em `custom/look.ts`). Falta a folha ao sol e à noite.
- Três caminhões em `kit/rigs.ts`: `vovo`, `caixote`, `gota`. Não estão na loja. O caminhão do amigo (`pal.ts`) ainda desenha sempre o avançado.
- Vistas novas em `scripts/dev/ouro.ts`: `roda`, `cabine`, `tresq`, `todo`, `perfil`, `dirige`; `o.noite()` acende a noite.

## Próximo passo, nesta ordem
1. Fotografar e acertar volantes, pintura e os três caminhões; só então passar os nomes à Empresa para a oficina.
2. Motor completo, um antigo e um moderno: radiador, reservatório de água, tampa de óleo, correia, mangueira; capô com dobradiça ou cabine que tomba. Cada peça com ponto nomeado para a tela de diagnóstico da Empresa.
3. Galões de água e de óleo com rótulo nosso.
4. Roda com tambor de freio que avermelha com o calor e pneu que rasga.
5. Caminhão velho: pintura gasta, ferrugem, amassado.
6. Caminhão-guincho nosso para resgate.
7. Braços e pulsos tortos ao volante, reclamação do dono: combinar com a viagem, que está em `src/3d/model/hands.ts`.
8. Animais: lista por jogo, depois macaco (76 mil triângulos), lobo (95 mil), coelho e cervo mais leves, orelhas e olho do macaco.
9. Avisar a Empresa dos ids das cargas; carga `animais` de longe para 6 mil triângulos; segundo lote de cargas; acampamento; barco, cais e tendinha; reparos do Garimpo.
