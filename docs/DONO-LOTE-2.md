# Pedidos do dono — lote 2 (nov–dez/2026)

Contrato de trabalho para os agentes. Tudo aqui foi pedido pelo dono (não técnico, muito exigente com o visual,
testa em celulares Android reais e iPhone via web, com a família e crianças de 5 a 15 anos).
Leia também `docs/DONO-PEDIDOS.md` (lote 1) e o doc do seu jogo.

Vídeos/fotos de referência do dono: `/root/.claude/uploads/e54d9133-8537-568e-8e68-c111f8896d63/`
(extraia quadros com `ffmpeg` para o scratchpad e veja com Read; não copie marca, nome, personagem ou arte de
jogo existente — só a ideia de mecânica e o nível de qualidade).

## 0. Regras que valem para todo mundo

- Público infantil: interface por ícone e voz, texto curto em pt-BR, nada 18+, IP original (sem marcas reais).
- Tela limpa no estilo Minecraft Bedrock mobile: nada sobreposto, pulo nunca em cima da hotbar, nenhum aviso
  permanente no meio da tela, objetivo/avisos pequenos no topo e somem sozinhos.
- 3D em primeira pessoa por padrão, botão de trocar câmera no topo, andar pelo `src/3d/fpkit`, avatar Bloop de papel 2D.
- Menu inicial padrão (`src/ui/startmenu`) com 3 saves; a intro cinematográfica roda de novo em todo save NOVO.
- **Ajudantes** (bots/seguidores/funcionários automáticos): sempre opcionais, **desligados por padrão**, com o nome
  "Ajudantes" e quantidade escolhida pelo jogador.
- Tem que rodar em tablet velho: tudo que é pesado entra por nível de qualidade (`src/3d/common/quality.ts`,
  `docs/QUALIDADE.md`); o nível mais baixo não pode ficar feio nem quebrar.
- Som e música próprios por jogo (`src/audio`).
- Recompensa tem que ter peso (modo sobrevivência, não criativo): nada de ganhar tudo fácil.
- Sempre mandar prints: gere folhas de contato PNG no scratchpad e cite o caminho completo no relatório.

## 1. Gráficos (pedido novo, vale para todos os jogos 3D)

"Deixar foda demais": geometria procedural, texturas PBR, dispersão atmosférica, nuvens volumétricas,
partículas de GPU, motion blur. Reclamações que motivam: "modelagem por código está feia" (tsunami, lava,
avião, aeroporto, construções), céu que muda de repente, água boa só na Jangada ("usar essa água em todos").
Módulo compartilhado: `src/3d/gfx` (ver `docs/GFX.md` quando existir). Os jogos adotam por nível de qualidade.

## 2. Jangada (virar "um Stranded Deep/Raft")

Referência: `b87cfce4-*.mp4` ("Simplesmente Raft. Era assim que eu quero.").
- Tubarão aparece logo no começo, ataca sem parar e não morre: as crianças não conseguem avançar. Tem que chegar
  mais tarde, dar trégua, poder ser espantado e morto; armas que afastam o tubarão.
- De cima da água dá para ver a sombra da ilha mas não o fundo: a ilha parece voar. Fundo do mar visível/sombreado.
- Construir paredes para cima como no Minecraft, com física; barcos montáveis (e helicóptero) como no Stranded Deep.
- Megalodon (chefe).
- A água está ótima: extrair para módulo compartilhado e reusar nos outros jogos.

## 3. Noites

Foto: `1e9ee906-image.jpg`.
- Não começar com a tocha na mão; machado está virado ao contrário.
- Faixa "Encontre o bebê perdido" grande e no centro, itens da HUD sobrepostos.
- Não dá para quebrar a cerca colocada e pegar os itens de volta.
- Bebê perto e fácil demais: tem que estar longe, numa jaula guardada por lobo, com quebra-cabeças/minijogos
  fáceis e variados (meta: ~100 tipos — ligar fios, manivela, combinação, etc.). Biblioteca compartilhada de
  minijogos em `src/minigames`.

## 4. Garimpo (ouro)

Referências: `21c267b7-*.mp4` e `936c72bc-*.mp4` (escavadeira com física de cavar e quebrar o chão, terra que
deforma, pilha de terra, cabine com monitor de nivelamento) — "só vai terminar o do ouro se ficar melhor que isso".
- Máquina de peneira aparece desde o início (devia ser silhueta até liberar), flutua e fica torta.
- Terreno não se adapta às construções.
- Peneira difícil de entender / automática demais.
- Trava de continuidade: depois do carrinho de mão o aviso de compra fica na tela para sempre e impede ganhar
  ouro (save travado). Saves já travados têm que destravar sozinhos.

## 5. Mundo (modo Minecraft)

Vídeo do próprio dono jogando: `c24ec6f7-video.MOV`.
- Menu/inventário igual ao Minecraft atual (busca de itens por categoria).
- Carrinho que aparece é desconhecido e os controles não funcionam; veículo pisca no chão; não sobe rampa.
- Uma casa que não devia existir, e o foguete sempre cai em cima dela.
- Blocos bugados, terreno não encaixa na grade; a marca de quebrar tem que aparecer só na face/área mirada e
  ficar fixa (hoje "dança" quando anda).
- Geração do mundo horrível (paredões tipo Far Lands).
- Mais mobs e funções; redstone, pistões, elevadores, carros (estilo Scrap Mechanic).

## 6. Cava & Fala (igual ao LAVOICE)

- Mapa "um lixo": usar o gerador de mapas. Não escuta direito ("trampolim" → "trapuline"); não pede permissão
  do microfone; recusa itens ("arma" → oferece canhão). Pesquisar o tamanho do banco do LAVOICE e chegar perto.

## 7. Pouso Forçado (Voo)

- Avião feio (tem que parecer um jato comercial moderno, sem marca), aeroporto sem vida.
- Cenas de abertura de alta qualidade. Emergências começam logo após decolar (cedo demais).
- O avião para de andar no ar e as linhas de velocidade congelam.
- Comissários (ajudantes) sentam nos assentos de tripulação quando ociosos e voltam depois do comando.

## 8. Desastres

- Fácil demais mesmo no mais difícil; escadas de telhado ruins.
- Começar desorientado em outro lugar e correr contra o tempo.
- Mais destruição (estilo Just Cause). Lava com textura/ondas feias; tsunami "grotescamente horrível".

## 9. Plataforma

- **Modo PC**: detectou teclado+mouse → esconder joystick/HUD de toque; HUD e ajustes iguais ao Minecraft;
  Tab etc.; todo jogo com mira (pelo menos um ponto), mouse preso na mira e solto nos menus.
- Todos os botões navegáveis por setas/controle; controles de PlayStation/Xbox funcionando em tudo (jogar na TV).
- Botão de pulo ainda longe/no canto em alguns jogos. Perguntar a idade (5–6, 7–9, 10–15…) para dimensionar e
  posicionar os controles (pesquisar como os grandes jogos fazem).
- Anel de interação desalinhado em volta dos botões.
- **Identidade na web/iPhone**: a versão web esquece o jogador; não há verificação além do apelido, a conta se
  perde. Tem que lembrar o aparelho e permitir recuperar a conta.
- **Online padrão**: início sincronizado (carregando 3-2-1) para todos verem a intro juntos, os outros aparecem
  como personagens na intro; só o líder aperta jogar, os outros votam e veem as escolhas do líder em tempo real;
  interface online padrão (chat, botões, diálogos) estilo Roblox; botão de convidar sempre no canto; quem sai
  sem querer volta com os mesmos itens.
- Notificação push no celular para convites.
- Versão de teste que gera um ZIP de telemetria (com tela de consentimento; só os 3 testadores): áudio
  transcrito, print a cada 30 s, tempo por jogo, logs, erros.
- Estudo: publicar no PlayStation (custo; grátis com microtransações).

## 10. Jogos novos

- **Vôlei** (`519dca16-video.MOV`): realista, Bloops 2D de corpo inteiro (duas mãos, pernas), animação de pulo,
  bola com marcador no chão (estilo Rocket League), ataques, ~50 arredores de estádio com a mesma quadra e
  pisos diferentes (areia/madeira/quadra), sem escorregar, bots opcionais, lobby na casa do treinador com sala
  vermelha/azul para escolher o time (veste o uniforme), área de treino, ranking, várias bolas.
- **Barbearia** (`4561838a-*.mp4`): ultra realista.
- **Asa-delta em dupla** (`833c2bff-*.mp4`, "quero esse jogo também só que melhor"): dois jogadores pendurados
  na mesma asa, física de balanço, percurso de obstáculos.
- Referência de apelo de anúncio (sem nada 18+): `089b458a-video.MOV`.

## 11. Motor (virar "um Roblox")

`docs/ENGINE-PLANO.md` (W1–W6) + tela de carregamento estilo Roblox para jogos criados + servidores com várias
sessões de N jogadores (50–100 por servidor).

## Garimpo 2 (revisão dos prints da escavadeira, na fila — depois do módulo gráfico)

A régua do dono: "só vai terminar o do ouro se ficar melhor que isso" (os dois vídeos de escavadeira).
- Buraco raso e borrado: malha fina local (≤ 0,15 m) na área de escavação, parede quase reta e nítida, 1,5–2,5 m de fundo.
- Caçamba parece placas pretas soltas: concha fechada, arredondada, de aço claro com desgaste, cheia de terra visível.
- Torrões poucos e lisos; monte parece textura pintada: mais torrões, pedras, raízes, sombra de contato.
- Monitor: acrescentar o perfil em corte (lateral) ao mapa de cima.
- Lâminas de grama dentro do buraco: remover onde cavou.
- Terra, rocha e pintura com os materiais PBR do `src/3d/gfx`; céu do meio-dia hoje é azul saturado demais.
- Sair do buraco a pé andou só 1,7–2,7 m em 5 s: investigar (risco de criança presa).
- "Bicho na pista!" não pode pausar o jogo com a escavadeira parada cavando.
- Tamanho da área: terminar em ~2–3 min para criança pequena.
- Sala com 2 jogadores: convidado marca área e recebe bônus.
- Primeira pessoa: o carrinho de mão em 1ª pessoa cobre o canto direito inteiro com interior preto chapado (visto em 1280×720); reposicionar e mostrar a caçamba com terra.
- Árvores com tronco cônico liso e copa em blocos: trocar pela vegetação do módulo gráfico.

## Versão final — modelos 3D e efeitos (pedido do dono, 28/12)

"Carrinho de mão, barragem estourando, efeitos, caminhão, escavadeira e outras máquinas, helicóptero, casa: tudo tem que ser 3D muito
bem feito. A loja estava incompleta: perfumes, Mercadinho. Tudo tem que estar nos trinques; criança se diverte e adulto se impressiona."

Prova objetiva: `node scripts/dev/modelos-shots.mjs <saida.png> <regex> [colunas]` fotografa cada modelo de perto (antes × depois).
Nota de corte, por modelo:
- Silhueta certa e reconhecível sem cor; cantos chanfrados/arredondados; painéis, emendas, parafusos, dobradiças, borrachas e bocais.
- Vidro que mostra o interior (banco, volante, painel); nada de vidro preto chapado. Farol e lanterna com lente e refletor.
- Material PBR com pintura, aço, borracha, cromado, terra e desgaste na borda; cor certa (o GeoBuilder escurece e satura, ver `vc()`).
- Letreiro inteiro (hoje sai "BLOOI" cortado), sem marca real.
- Partes que mexem ligadas ao que o jogador faz: roda, suspensão, esteira, pistão, porta, limpador, rotor, ventoinha.
- Nível de detalhe por distância e por qualidade; medir triângulos e draw calls no mínimo.

Efeitos que precisam impressionar: barragem estourando (trinca, jato, parede cedendo em pedaços, onda de lama que arrasta coisas, névoa,
som grave, câmera tremendo, rio que baixa depois), poeira, faísca, fumaça de escapamento, água da lavadora, vento do helicóptero.

## Recados do dono em 28/12 (tarde)
- **Dois jogos novos:** `docs/JOGO-AGULHA.md` (online até 6) e `docs/JOGO-GRAMA.md` (online até 4). Todos os jogos são pensados para jogar juntos.
- **APK novo, do zero:** nada foi para a Play Store; saves antigos podem se perder. Anúncios entram depois.
- **Passe:** nada perdido importa; o de lançamento vale já e a troca começa na virada do ano.
- **Modelos do jogo inteiro:** "praticamente todos os modelos do jogo eram mal feitos". Depois do Garimpo e do Pink, passar a nota de corte em
  TODOS os jogos 3D (veículos, móveis, ferramentas, árvores, casas, bichos, itens de mão). Régua do carrinho: vídeo `001b585c-*`.
- **Nada fica de fora do APK final:** barbearia, asa-delta em dupla e motor/criação da comunidade entram ANTES do APK 1.4.0 (junto com tudo que já está nesta lista).

## Otimização (ideias do dono: frustum culling, occlusion culling, LOD)
Situação medida no código em 28/12: o three já corta objeto fora da câmera, mas há ~115 `frustumCulled = false` (Floresta 30, Garimpo 20,
Noites 15, Jangada 14, Voo 10…) e cada InstancedMesh é cortado inteiro ou nada; LOD existe em parte (Garimpo, Floresta, natureza); de oclusão
não há nada (as buscas por "oclusão" acham só sombra de canto).
1. **Frustum:** módulo comum para instanciados em blocos (célula com esfera própria, some a célula fora da câmera); rever cada `frustumCulled=false`
   (só fica onde o shader move o vértice, com esfera calculada à mão).
2. **LOD:** 3 níveis com histerese (perto = modelo completo, médio ≈ 25%, longe = cartaz/silhueta), troca com pontilhado para não "pular"; sombra some antes do modelo.
   Modelos novos (carrinho 17k, escavadeira 46k triângulos) só podem ir para o tablet com isso.
3. **Oclusão:** barata e por CPU: salas/portas em interiores (loja, casa, aeroporto, Anomalias, caverna), horizonte do terreno em mapa aberto (morro esconde o que está
   atrás) e prédio grande como tapador. Nunca esconder jogador, bicho ou som.
4. Medir antes/depois por jogo e por nível de qualidade (`scripts/qa/perf.mjs`): draw calls, triângulos, ms de CPU. Sem ganho medido, não entra.

## Recados do dono em 28/12 (16h UTC)
- **Régua do Garimpo:** vídeo `2613a468-*` (quadros em `ref/v2613.png` do rascunho): cabine com alavancas, vidro, joystick e tela do veículo; braço com pistão e mangueira; barro que cai em pedaços; **água que
  obedece à terra** (cava → entra; tapa com terra → represa; abre → corre com espuma e barro); mata e morro reais; som de motor, hidráulica, água e pedra.
- **Frota que falta:** caminhão **baú**, carreta/cavalo com **tritrem** (articulado, manobra de verdade), caminhão-prancha para levar a escavadeira, caminhão-pipa. "Fez só o caçamba."
- **Lona:** puxar a lona por cima da carga (tecido), prender com ganchos/cordas; sem lona a carga cai e molha na chuva; no baú, abrir porta, rampa, arrumar e amarrar carga.
- **Embarcações:** jangada, barco e **navio** com física e construção por peças (casco, convés, motor, leme, vela): flutuam pelo peso e pela forma, adernam, furam e afundam.
  Entram na Jangada, no Mundo e no Garimpo (**lagos grandes** onde se precisa de barco/navio e **draga** para tirar ouro do fundo).
- **APK só quando estiver 100%.** "Só não enrola."

## Vôlei 2 (depois de juntar `wip/online` e `wip/gfx`)
Jogo junto na principal em 28/12, sozinho do começo ao fim. Falta: (1) online até 6×6 pela sala padrão (`docs/VOLEI.md`); (2) visual pela régua: areia com pegadas e relevo, piso com reflexo,
palmeiras e árvores da natureza comum, arquibancada e postes modelados, luz e sombra suave, partículas de areia; hoje é liso e de poucos polígonos; (3) ícones de bonequinho de linha → Bloop com volume;
(4) `ginasio`, `circo`, `grandearena` e `mundial` são a mesma arena; (5) dificuldade do topo: criança simulada vence 0/6 contra nível 0,5; (6) ouvir som e música.

## Recados do dono em 28/12, ~16h40 UTC (sobre os prints do teste automático e da cabine)
- **Jangada:** água com qualidade horrível de perto e submersa pela metade.
- **Mundo:** dá para ver a junção dos blocos no chão (linhas). Não pode existir; textura feia. O print seguinte (machado) já achou bem melhor.
- **Pink:** árvore é um palito com uma bola; fim da rua e céu feios.
- **Vôlei:** cenário tem que subir de nível; no mínimo toda a região da quadra em alta qualidade com os módulos novos.
- **Voo:** a frente do avião está estranha, avião não é assim (nariz, para-brisa).
- **Anomalias:** monstros têm que **dar medo**; "muito ruim". Jogou e achou um lixo, não lembra o jogo de referência. Refazer (Anomalias 3): clima, criaturas, regra do jogo, sustos.
- **Versões 2D** (Desastres 2D e outras): rever uma por uma; ou ficam boas ou saem da frente.
- **Estrada do Garimpo (círculo verde):** dá para ver os quadrados do terreno e da água, neblina branca no fim da pista, morros lisos, carro que é uma caixa preta, poças de borda reta.
Regra: print de teste automático (gráficos no Mínimo) também tem que ser bonito; é o que muita gente vai ver em tablet barato.

## Recados do dono em 28/12, ~17h10 UTC (com 5 prints riscados)
- Frete na estrada: ainda aparece a estrada velha (cinza, morro branco e verde borrado, quadrados no asfalto, telhado cortando a tela). Toda viagem tem que usar a estrada nova.
- 99 Noites: fogo da fogueira é um triângulo. Refazer com fogo de verdade, e usar o mesmo em todos os jogos.
- Ícones das ferramentas (machado, lanterna, tocha) e do frete estão feios.
- Desastres: cenário praticamente todo refeito; escada bate a cabeça no teto; fácil demais; torres que caem. Plano em `docs/DESASTRES-3.md`.
- Desastres: coqueiro nasce do meio da água, caixa de correio é um cubo amarelo.
- Jangada: o que vem boiando são blocos e não dá para saber o que é; tambores embaixo da jangada todos iguais e tortos; textura ruim.
- "Elevar o nível de tudo."

### Jogando o 1.3.10 no celular (28/12, ~17h40 UTC, 2 fotos do Desastres)
- App novo não atualiza o antigo (outro nome de pacote): modo teste com dinheiro ilimitado no APK de teste.
- 3D precisa dizer o que fazer durante a contagem; abrir em 3D por padrão.
- Cidade: prédios de fundo em caixa boiando no mar, cubos, morro em degraus. Refazer primeiro.
- Queda: laje parada no ar, furo é mancha pintada, nada amassa, casa vira caixa aberta. Ruas se encontram errado.
- Barras do Android aparecem por cima do jogo.
