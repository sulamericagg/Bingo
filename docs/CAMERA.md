# Câmera comum de 3ª pessoa — `src/3d/orbit`

Uma câmera só para todos os jogos: um dedo gira para qualquer lado, dois aproximam, ela desliza e para com peso,
encosta nas coisas e **nunca entra nelas**, nem no chão. No veículo volta sozinha para trás, acompanha curva e ré e
sente de leve a aceleração e a lombada (a chave "Câmera calma" nos Controles desliga).

```ts
import { CamWorld, OrbitCam, OrbitTouch } from '../../3d/orbit';

const world = new CamWorld();
world.ground = (x, z, y) => alturaDoChao(x, z);        // y = altura de quem pergunta (gruta, viaduto)
world.box(x, y, z, meiaLargura, meiaAltura, meioComprimento, rumo); // casa, muro, galpão
world.fill = (w, x, z, R) => { /* a cada quadro: trânsito, árvore por perto: w.box / w.cyl / w.leaf */ };

const cam = new OrbitCam('pe' | 'carro' | 'carreta', world, { /* ajustes */ });
const touch = new OrbitTouch(rootEl, cam);

// a cada quadro, DEPOIS de mover o personagem:
touch.update(dt);
cam.update(dt, camera, { x, y, z });                                  // a pé (altura do peito)
cam.update(dt, camera, { x, y, z, yaw, v, ax, ay, spine });           // veículo
// ao sair: touch.destroy()
```

- **Rumo:** 0 olha para +z (`sin, cos`), como os veículos. No fpkit (0 = −z) use `cam.fpYaw`; para "andar para onde a
  câmera olha", o passo é `(sin(cam.yaw), cos(cam.yaw))`.
- **`spine`** (carreta, reboque): pontos `x,y,z` da frente para trás (nariz, engate, traseira). A distância conta o
  comprimento todo e de lado o conjunto inteiro cabe na tela.
- **Próprio veículo:** `const [a, b] = world.rig(2)` e, a cada quadro, `setBox(a, …)`. A câmera gira por fora dele.
- **Perto/longe do jogo:** `cam.scale = 1 | 1.6` (chega macio). **Teletransporte/troca de vista:** `cam.snap()`.
  **Botão "atrás":** `cam.recenter()`. **Voltar para outro lado** (engate, descarga): `cam.home(yaw, pitch)`. **Batida:** `cam.jolt(0..1)`.
- **HUD na frente do boneco:** `cam.frameX` (rad) empurra o sujeito para o lado livre.
- **Boneco colado na câmera:** `cam.seen` (0..1) = quanto dele mostrar.
- **Menu, cabine, câmera fixa:** `touch.setEnabled(false)`.

## O que é cada coisa no mundo

| papel | exemplos | como a câmera trata |
|---|---|---|
| parede (padrão) | casa, muro, barranco, pedra, copa fechada | chega para a frente dela; no veículo sobe para ver por cima |
| fino (`thin`, cilindro < 1 m) | poste, tronco, placa, carro passando | nunca mexe na câmera: ela atravessa e a peça fica pontilhada (`veil(material)`) |
| folha (`leaf`) | copa e moita | igual ao fino: `veil(material)` |
| `own` | o próprio veículo | fica sempre por fora |

Direto das malhas: `addObject(world, peça)` (caixa da peça já posicionada; `from` = só a cobertura) e, dentro do `fill`,
`addTrees(w, forest.trunks, x, z, R)` para a mata do módulo de natureza.

Mundo de blocos: `world.extra = blockDist((x, y, z) => blocoCheio(x, y, z))` com o ponto em metros.
Chão caro de calcular (ruído, spline): `world.ground = cachedGround(fn)`.

## Toque

Quem cuida dos dedos é `surfaceOf` (docs/CONTROLES.md): cada dedo tem um dono. O giro só começa em cima do canvas ou da
própria superfície; botão, painel e texto nunca giram a câmera. Camada transparente do jogo por cima da cena:
`through: '.minha-camada'` (ou `pointer-events: none` nela).

## Provas

- `node --expose-gc scripts/dev/camera-prova.mjs` (5 s): gira 360° em volta de cada obstáculo em várias alturas e
  distâncias, dirige, compara 30 × 60 × 120 quadros e conta quadros dentro de algo (**tem de dar 0**).
- `node scripts/dev/camera-fotos.mjs <pasta>`: a mesma cena no navegador, com raio contra as faces de verdade, dedo de
  verdade e fotos.

## Onde parou (29/12/2026)

Etapa 1 fechada em `ecbc511`; o que vem depois está neste ramo, compila, mas **ainda não foi aberto no navegador**.

1. **Pulo junto das árvores: resolvido na prova em node.** Tronco, poste e copa não puxam mais a câmera; parede e afins
   encurtam o braço olhando 0,6 s adiante no giro; se não der tempo, a câmera segura o giro em vez de pular.
   242.926 quadros, 360° em 3 s: 0 dentro de coisa grossa, **2 saltos acima de 0,5 m** (meta: 0), os dois na carreta
   junto da casa (`[21.5, -24, 0.5, 0]`, altura 0,05, zoom 1,8; o maior 5,8 m). Mais rápido (`GIRO=1.7`) são 15.
   Suspeita: em `update`, no trecho "não coube no quadro", nenhum candidato cabe e ele cai no `squeeze` de uma vez.
   O giro segurado chega a 60° no pior caso (barranco atrás, outro caminhão): conferir na mão se incomoda.
2. **30 × 60 quadros:** a espera agora conta da hora em que o dedo saiu. Máximo caiu de 73 para 43 cm, ainda não zerou
   (média 2,2 cm).
3. **Falta:** passar `veil` nos materiais finos da cena de teste e do Garimpo (mata, postes, trânsito); sem isso a câmera
   mostra o miolo do tronco. Repetir `camera-fotos.mjs` e medir de novo o deslize (inércia 0,3 → 0,2).
4. **Garimpo, estrada (`haul/level.ts`): ligado, sem teste nenhum em tela.** `scripts/dev/camera-garimpo.mjs` ainda não
   rodou até o fim (a 1ª tentativa parou na tela inicial, esperando `[data-new="0"]`). A Viagem (`viagem/view.ts`) não foi tocada.
5. **Ordem dos jogos:** Ouro Truck primeiro (mudança pequena por cima de `wip/viagem`, combinada com a equipe da viagem;
   ainda não falei com ela), depois Garimpo, Jangada, Noites, Mundo e Pink. Em cada um: toque de verdade em 915x412, em
   volta do veículo e da pessoa perto de árvore, muro e barranco, com folha de quadros.
