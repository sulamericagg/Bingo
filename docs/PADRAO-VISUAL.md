# Padrão visual e de visibilidade (vale para o jogo inteiro)

Dono, 28/12: aprovou o caminhão, o carrinho e a escavadeira novos ("é essa qualidade que eu quero") e reprovou os cenários: "a água, tudo, dava
pra deixar mais realista", "tirou um monte de print e tu não olhou". A régua do cenário é o caminhão (`wip/modelos`, `g-caminhao`): **se ele parecer
colado de outro jogo quando entra na cena, a cena está reprovada.**

## 1. Revisão de print (obrigatória antes de dizer "pronto")
Abrir cada print sozinho, no tamanho cheio (nada de aprovar pela folha), e escrever uma linha por item: defeito achado ou "ok".
1. **Buraco e emenda:** pedaço faltando, borda reta em água/lava/terreno, remendo de outra cor, objeto flutuando ou enterrado, piscada.
2. **Encontros:** água × parede/areia/objeto, lava × chão, terreno × construção, tronco × chão. Sempre tem espuma, molhado, brasa, sujeira ou grama.
3. **Material:** nada em cor chapada; madeira, telha, reboco, folha, pedra e metal têm textura, relevo e desgaste próprios.
4. **Forma:** nada de pirâmide, caixa, bola ou tubo fazendo papel de coisa real (vulcão, casa, mão, copa, pedra).
5. **Luz:** sombra de contato, céu combinando com a luz do chão, sem preto fechado nem branco estourado.
6. **Repetição:** padrão que se repete, xadrez ao longe, serrilhado.
7. **Câmera:** nada colado tapando a tela; objeto perto fica transparente.
8. **HUD:** nada cobrindo botão, texto legível.
9. **Movimento:** sequência de 4 quadros para água, lava, fumaça e destruição; foto parada não prova efeito.
Olhar de dentro do jogo (altura dos olhos), de perto, de longe e de cima, no nível Alto E no Mínimo.

## 2. Alvos de cenário
- **Água:** cor pela profundidade, reflexo do céu, brilho do sol, transparência no raso com fundo visível, espuma na costa e em volta de TUDO que ela toca, molhado na parede,
  objetos boiando. Tsunami: crista que quebra, parede grossa e turva com sujeira, base de espuma com volume e respingo (nunca branco sobre fundo branco), água marrom depois.
- **Lava:** crosta escura rachada com brilho nas fendas, frente irregular que avança em blocos, luz laranja no que está perto, fumaça, brasa, ar tremendo; queima e derruba o que toca.
- **Vulcão:** cratera, encosta com sulcos, rios de lava, coluna de fumaça.
- **Árvore e planta:** tronco com casca e raiz, copa de folhas de verdade, variação de tamanho e cor, vento; nunca bola nem quatro tiras.
- **Construção:** telha, beiral, calha, moldura e vidro com profundidade, reboco gasto, interior visível pela janela; quebra mostrando tijolo e ferro.
- **Mão:** com dedos, segurando de verdade.

## 3. Visibilidade (frustum, oclusão, LOD, cartaz)
**O mundo existe sempre; só o desenho muda.** A simulação não sabe o que está na tela: veículo descendo o morro fora da vista continua descendo, bicho continua andando, som continua.
Longe, a simulação anda em passo mais largo (posição, velocidade, rota), e ao chegar perto passa para a física completa no lugar certo.
- **Colisão** independe do nível de detalhe: forma simples e fixa, igual para todos os jogadores no online.
- **Distâncias:** completo → médio → simples → cartaz (foto do próprio modelo tirada de vários ângulos ao carregar, com normal para receber a luz) → mancha no terreno.
  Troca pontilhada, com folga para não ficar indo e voltando. Vale para árvore, casa, veículo e jogador distante.
- **Luneta, zoom e mira:** o nível de detalhe usa o tamanho na TELA (distância ÷ zoom), então o que a luneta mostra fica completo.
- **Sombra e reflexo:** o que está fora da tela mas projeta sombra visível continua projetando.

### Oclusão que não erra
1. Na dúvida, **desenha**. Só esconde o que está 100% coberto, com folga, por tapador sólido.
2. Tapador é declarado à mão ou calculado por DENTRO do sólido (menor que o objeto). Textura com transparência, grade, cerca, vidro, folha e porta aberta **nunca** tapam.
3. Muro com furo vira vários tapadores em volta do furo, e o furo fica de fora. Quebrou um pedaço, o tapador muda **no mesmo quadro**.
4. Câmera que vira rápido, teletransporta ou muda de zoom: um quadro desenhando tudo que está no frustum.
5. Nunca se aplica a colisão, som, simulação, rede ou alvo de missão.
6. **Prova automática:** em ~200 posições por mapa, com muros furados e quebrados, comparar a imagem com e sem oclusão. Diferença de pixel além da tolerância = reprovado.
7. Se o ganho medido não pagar o custo naquele jogo, fica desligado nele.

## 4. HUD (vale para todos os jogos, em pé e deitado)
Dono, 28/12, sobre o Garimpo deitado: "olha o HUD, os bonecos de pau, credo… tá tudo cagado". Defeitos vistos: boneco de palito no botão de sair, rótulo escapando do botão,
nove blocos em cima com tamanhos e formatos diferentes, duas barrinhas que ninguém entende, pedais que parecem botões de formulário.
- **Teste do play:** olhando a tela deitada num celular de 6", dá vontade de jogar? Uma criança que não lê entende cada botão? Se não, refaz.
- Na tela só o que se usa AGORA. Dirigindo: pedais, volante/direção, caçamba, sair, velocidade/combustível. O resto fica no menu de pausa ou aparece quando muda.
- No máximo 3 blocos em cima; uma família só de formas, tamanhos, bordas e sombras; alinhados às margens e longe do entalhe do celular.
- Ícones desenhados com volume e cor (Bloop, porta, caçamba, pedal), nunca palito nem linha fina; sem rótulo se o ícone já diz; se tiver rótulo, ele cabe.
- Botão responde na hora: afunda, brilha, vibra leve. Pedal parece pedal; painel do veículo é um painel.
- Centro da tela livre; nada em cima da mira nem do veículo.

## 5. Técnicas pedidas pelo dono (28/12) e onde entram
Uma implementação comum por técnica; os jogos só ligam. Tudo por nível de qualidade (Mínimo a Ultra), com custo medido. Se o nível não aguenta, a técnica cai, a arte não.

| Técnica | Onde | Nível mínimo | Nível alto |
|---|---|---|---|
| Normal/bump, rugosidade, ruído procedural | `3d/gfx/pbr`, `3d/model/mats` | textura pequena com normal | detalhe em 2 escalas |
| Céu HDR (gerado do nosso céu, sem foto de terceiros) | `3d/gfx/env` | luz de ambiente fixa | atualiza com a hora |
| Luzes de verdade no cenário (poste, farol, lanterna) | cada jogo | 1–2 luzes + brilho falso | mais luzes, cone volumétrico |
| Sombra suave, oclusão ambiente | `core/quality`, `gfx/post` | sombra de contato pintada/assada | cascata suave + AO de tela |
| Reflexo plano, refração, absorção pela profundidade | `gfx/water` | céu refletido + cor por profundidade | reflexo da cena + refração |
| Ondas de Gerstner, espuma pelo jacobiano, flutuação | `gfx/water` | 2–3 ondas, espuma nas bordas | 6–8 ondas, espuma na crista |
| Luz atravessando folha, pele, cera (SSS barato) | materiais | termo simples no shader | com espessura |
| Nuvem por ray marching | `gfx/clouds` | nuvem pintada | volumétrica em baixa resolução |
| Partículas em GPU, instâncias espalhadas | `gfx/particles`, `3d/nature` | poucas | milhares |
| Profundidade de campo, borrão de movimento, bloom, cor | `gfx/post` | só cor | tudo, com DOF só em filme e foto; borrão desligável |
| Raio fractal | clima | linha ramificada | + clarão e som atrasado |
| Fratura de Voronoi | destruição (Desastres, barragem, muro) | pedaços pré-calculados | mais pedaços e poeira |
| Tecido | lona, vela, bandeira, capa | malha pequena | malha maior com vento e colisão |
| Cinemática inversa | mãos em volante/alavanca/ferramenta, pés no chão, braço da escavadeira | mãos | mãos + pés |
| Corpo rígido | carga, destroços, veículos | poucos corpos, dormem | mais corpos |
| Fachada modular, trim sheet, decalque | construções e cidades | igual | + detalhe |
| Trânsito com IA | Mundo, Desastres, aeroporto | poucos carros | mais carros |

**Otimização:** luz assada (lightmap/vértice) em cenário parado; fila de objetos reaproveitados (sem criar lixo durante o jogo); malha quantizada (posição 16 bits, normal 8 bits);
juntar desenhos (batch/instância/atlas); trim sheet; LOD, cartaz e oclusão (seção 3); código morto fora do pacote e jogo carregado só quando abre.
**Som:** tudo sintetizado por nós (nossa síntese já faz o papel de jsfxr/Tone.js). Melhorar: som 3D com distância e direção, abafado atrás de parede e debaixo d'água, eco por ambiente,
motor com camadas por rotação e carga, materiais diferentes ao bater/raspar/cavar. Steam Audio e Miniaudio são bibliotecas nativas de C/C++: não entram no app web; copiamos a ideia. LMMS é programa para compor.

## 6. Água viva e barcos (dono, 28/12)
"Metade do barco está no fundo e não tem água ali dentro… senão a água passa dentro. Tem que ter peso. Helicóptero passou perto da água, carro caiu na água, aquele pleft."
- **Máscara de água:** cada casco leva uma malha invisível que fecha o vão interno; onde ela aparece, a superfície do mar não é desenhada (stencil ou profundidade). Vista de dentro do porão, por escotilha,
  de cima e com onda alta: nunca mar dentro do casco, e o mar continua visível por fora e pela janela. Vale para jangada com porão, bote, navio, carro e avião boiando.
- **Água de dentro é outra água:** nível próprio por compartimento. Furo ou onda por cima enche; balança com a inclinação; pesa; dá para tirar com balde ou bomba; passou do limite, afunda.
  Quando o compartimento enche até o nível de fora, a máscara dele some.
- **Peso e empuxo:** calculados por pontos/volume do casco contra a MESMA onda que o shader mostra (a função da onda é uma só, em CPU e GPU). Carga, gente e canhão mudam a inclinação.
- **Água que reage (campo de ondulação):** textura de altura em volta da câmera com equação de onda. Quem mexe nela: casco (esteira e onda de proa), nadador, peixe, chuva, objeto caindo, tiro, explosão.
- **Queda ("pleft"):** pela velocidade e massa: coroa de água, coluna que sobe e cai, gotas, espuma que fica e some, onda em anel, som por tamanho, balanço de quem está perto. O objeto afunda, volta e boia, ou vai ao fundo.
- **Vento do helicóptero:** perto da água, disco achatado com anéis correndo para fora, névoa e espuma; na terra, poeira e folhas; capim deita. Cresce conforme desce.
- **Ragdoll:** corpo mole com juntas quando o Bloop, bicho ou passageiro é arremessado; mole na água, volta a se levantar. Carro na água: boia um pouco, embica pelo motor, enche, afunda; dá para sair pela porta/janela.
- Nível Mínimo: máscara, peso, água interna e respingo simples continuam; o campo de ondulação vira anéis desenhados.
Usam: Jangada, Mundo, Garimpo (lago, balsa, draga, helicóptero), Desastres (tsunami, carros), Voo (pouso na água).

## 7. Nada de corte seco entre superfícies (dono, 28/12)

"Limpa a parede, ele limpa o bloco inteiro e fica um vão com a outra parede… um sujo, o outro limpo… tem que ter uma mistura, um gradiente. Vale para todos os jogos."

- **Sujeira, tinta, lama, neve, molhado, queimado e desgaste são máscaras contínuas no espaço do mundo**, nunca um valor por bloco. Duas paredes vizinhas leem a mesma máscara; a emenda some sozinha.
- Limpar e pintar é com pincel: apaga onde a mão passou, com borda macia e irregular (ruído), escorrido e brilho de molhado que seca. Ao chegar perto do fim, o resto some em ondas, sem quadrado.
- **Vão entre peças:** paredes, pisos e blocos se encontram com a borda soldada (cantos em meia-esquadria ou coluna de canto, 1–2 cm de sobreposição por dentro). Nenhuma fresta mostra o fundo. Textura contínua pela posição no mundo, não recomeçando em cada peça.
- **Terreno:** terra, grama, areia e pedra se misturam pela altura de cada textura, em faixa de 0,5–2 m com ruído. Objeto encosta no chão com sujeira, grama ou sombra de contato na base.
- Água com margem (areia molhada, espuma), estrada com acostamento, telhado com parede, casca com raiz e terra: sempre uma transição.
- Tablet velho: a máscara é uma textura pequena por ambiente (256–512), com um único canal por efeito; a mistura cabe em todos os níveis.
- Módulo comum `src/3d/surface/` (máscara, pincel, mistura por altura, soldar bordas), usado por Pink, Casa, Garimpo, Noites, Mundo, Desastres e o motor. Teste: print da emenda, a 1 m, sujo ao lado de limpo, sem linha reta visível.
