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
| fino (`thin`, cilindro < 0,5 m) | poste, tronco, placa, carro passando | passar na frente da imagem não mexe na câmera; só desvia se for encostar |
| folha (`leaf`) | copa e moita com `nearFade` no material | desvia se der; se atravessar, a folha esmaece |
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
