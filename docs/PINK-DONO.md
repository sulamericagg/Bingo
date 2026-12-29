# Bloop Pink / Mercadinho — pedidos do dono (contrato para a próxima fase)

Vale para os 3 modos (Minha Loja, Mercadinho, Fábrica). Objetivo: sensação satisfatória nas interações e
**recompensa com peso** — conquistar custa esforço (como sobrevivência no Minecraft vs criativo). Nada de dar tudo fácil.

## Espaço e progressão
- Começa PEQUENO: uma pecinha tipo garagem, com o caminhão encostando. Expande comprando a sala/lote do lado e
  quebrando a parede (como nos jogos do gênero); o salão pode ficar enorme no fim.
- Aluguel sobe com o tamanho. Pode COMPRAR o prédio: muitíssimo caro (meta de longo prazo), acaba o aluguel.
- Decorar literalmente tudo (paredes, piso, móveis livres), loja "com a cara do jogador" mas no estilo rosa.
- Montar áreas: escritório (contabilidade/financeiro, computador de pedidos), CD de estoque.
- Fábrica: mesma expansão/decoração; foco em estoque e montagem de caixa com minigames; pedidos chegam pelo site.

## Caixa e dinheiro (famoso nos jogos do gênero — pesquisar)
- Troco com notas e moedinhas que você toca e elas sobem/empilham no balcão; brincar de troco, às vezes falta troco.
- Pix/cartão vão para a conta; dinheiro vivo fica no caixa.
- Fechar o caixa no fim do dia e levar ao BANCO do outro lado da rua (depositar/sacar; buscar troco).
- Muito dinheiro em papel na loja = risco de ASSALTO (raro, nunca nos primeiros dias): assaltante ameaça, minigames
  para evitar. Segurança reduz muito a chance; evoluindo segurança (nível 5–10, câmeras) chance ~0 e fica automático.
- Fechar a loja: virar a plaquinha na porta (ou funcionário). Ficar aberto até tarde aumenta risco.

## Furto
- Cliente ladrão: caretas, olha para os lados, esconde item atrás, sai andando reto pelo meio da loja (visível,
  dá para perceber e barrar). Segurança (Bloop com roupa de segurança, óculos escuros, quepe) barra: "opa!".
  Às vezes o segurança está distraído (assobiando) e o ladrão escapa. Nível de segurança/câmeras reduz.

## Funcionários
- Contratar quantos quiser; cada um com função: caixa, financeiro (vai à sala do financeiro, dá alertas e
  recomendações "compre tal coisa"), gestor de estoque, repositor, faxina, segurança... Ao ativar ele entra pela porta e
  vai ao posto. Muitas funções para ser divertido.

## Interatividade / minigames
- Provador de perfume: clientes borrifam, reagem (gostam de um, não de outro).
- Teste de unhas: pintar as unhas (minigame/demonstração), clientes testam cores e escolhem.
- Provadores em geral; muitos minigames e interações satisfatórias.

## Vida do dono (mesma quadra)
- Mora num prédio na mesma quadra: sobe a escada, corredor, quarto. Dormir, tomar banho, deveres de casa.
- Sem banho: clientes reclamam ("tá fedendo").

## Avaliações (estilo perfil de empresa no Google)
- Tela com nota em estrelas, comentários com fotinho e perfil dos clientes, atualiza por semana.
- Foto da empresa = fachada atual (mudou a frente, muda a foto).

## Mercadinho
- Mesma base. Hortifruti, açougue/carnes (geladeiras/freezers). Cuidar da ENERGIA: se cair a luz, perde as carnes
  (gerador/no-break como melhoria). 3 saves.

## Tela limpa
- Sem poluição nas laterais/meio da tela (lembrar o aviso de madeira que ficava no meio o tempo todo). Avisos curtos e
  recolhíveis; HUD padrão Minecraft mobile.

## Situação em 29/12 (branch wip/pink)
Testado por toque em 915x412 (loja de beleza): P1 loja de móveis em 3 colunas, P2 cofre na grade, P4 vagas da
prateleira, P5 caixa não atravessa parede (200 caixas), P6 segurar o móvel, P7 atender com cartão, Pix e dinheiro,
P3 lixeira muda de lugar (falta repetir "jogar fora na calçada").

Falta:
- P8 cena de abertura da Fábrica: não começado (`src/games/pink/intro/aberturas.ts`).
- Juntar o HUD liso comum (c3f867a, 6a19ffc) e rodar `node scripts/qa/toque.mjs pink`, mercadinho e fabrica.
- Rever em print: HUD fino do Pink, texto da tela do caixa, móvel em tela cheia, menu de segurar.
- Repetir `scripts/dev/pink-mexer.mjs` em 1280x800, em pé e no Mercadinho; Fábrica depois das caixas novas; online.
- Subir o nível dos objetos e menus do Mercadinho e da Fábrica.
- Lote 3: preços com nome e recomendado, interior da casa e do hall, caminhão de entrega, lençol, elevador, gerador,
  banco, buraco na parede com relevo, som de passo por piso, colisão em tudo, capa igual à cena.
- Textos novos nos 11 idiomas.
