# Nada se perde (Ouro Truck)

Quem atualiza pela loja continua com tudo: empresa, dinheiro, caminhões, peças, pessoal e viagem no meio.

1. Campo novo entra opcional e `upgrade()` (src/games/ouro/save.ts) preenche o que falta. Campo antigo nunca muda de sentido nem some.
2. Caminhão, peça, carga e logotipo têm `id` de texto. Um `id` que já saiu na loja nunca é apagado nem reaproveitado: se sair de venda, continua existindo para quem tem.
3. Cidade é guardada pelo NÚMERO dela na lista `ABERTAS` (src/ouro-app/brasil/dados.ts). Cidade nova entra só no FIM da lista.
4. Mapa refeito: o caminhão no meio da viagem volta para a cidade mais perto, com a carga paga. Nunca zera a empresa.
5. Todo save que já saiu numa versão fica em scripts/dev/saves.ts. O teste abre cada um na versão nova e confere campo por campo. Roda antes de todo APK.
6. O aplicativo guarda cópia reserva (bw-ouro-bak); save que não abre é guardado em bw-ouro-ruim, nunca jogado fora.
7. O pacote (`com.teamross.ourotruck`) e a chave de assinatura nunca mudam: trocar um deles faz a loja tratar como outro aplicativo e a pessoa perde o save.
