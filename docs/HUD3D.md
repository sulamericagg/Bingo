# HUD3D: peças de HUD com volume

Código em `src/ui/hud3d/`. Exemplo completo: `src/games/garimpo/hud.ts` + `garimpo.css`.
Regras de desenho e o que pode ficar na tela: seção 4 de `docs/PADRAO-VISUAL.md`. Toque: `docs/CONTROLES.md`.

## Começar

```ts
import { btn, Dash, ensureHudDefs, H3I, pedals, ring, setIcon, SteerWheel } from '../../ui/hud3d';
ensureHudDefs();                       // degradês dos ícones (uma vez por página)
root.classList.add('h3-root');         // variáveis de tamanho e cor; veste também o joystick comum
el.innerHTML = btn('big amber meu-cavar', 'shovel', 'Cavar', ring('meu-anel'));
bindButton(el.querySelector('.meu-cavar')!, { onPress, onRelease }); // de src/ui/touch
```

| Peça | Uso |
|---|---|
| `btn(classes, ícone, aria, extra)` | botão redondo; tamanho `sm` (46), padrão (60), `big` (88); cor `amber green blue red`; estados `on`, `hot` (aro dourado: "faça isto agora") |
| `ring(classe)` | anel que enche em volta do botão: `--v` 0..1, `--c` cor |
| `setIcon(botão, ícone, aria)` | troca o desenho sem perder anel, número nem ouvinte |
| `<em>3</em>` dentro do botão | número no canto (quantidade, preço) |
| `.h3-cap` / `.h3-tag` | cápsula de números / plaquinha curta (ícone + poucas palavras) |
| `.h3-m` | medidor redondo pequeno: `--v`, `--c`, classe `low` pisca |
| `pedals(clFreio, clAcel, …)` | freio largo vermelho e acelerador alto verde; inclinam ao apertar |
| `new SteerWheel(superfície, { zone, lift })` | volante; `read()` uma vez por quadro, −1..1 (dedo e controle; passe a direção do teclado em `read(n)`) |
| `new Dash(máx, íconeCarga)` | painel: `set({ speed, fuel, load, gear, hand })`; `setup()` ao trocar de veículo |

## Regras

1. Em cima, no máximo três blocos. O que não serve AGORA some ou vai para a pausa.
2. Ícone sozinho. Texto só onde o desenho não explica (ação do lugar, aviso).
3. Cada botão tem lugar fixo; aparecer ou sumir não empurra os outros.
4. Cor `amber` só na ação principal; `hot` só no próximo passo. O resto é neutro.
5. Deitado: painel entre os polegares. Em pé: painel no rodapé e controles logo acima.
6. Tamanhos sempre `calc(Npx*var(--s))`: acompanham idade e tablet.

## Ícone novo (`icons.ts`)

Quadro de 64, luz de cima à esquerda, contorno `#24150c` de 2,6, corpo com um degradê da tabela `GRAD`,
um brilho (`hi`) e sombra no chão (`floor`) quando o objeto fica em pé. Cabos e canos: traço escuro grosso
e, por cima, o mesmo traço mais fino e claro. Confira em 80 e em 26 px antes de usar.
