# Áudio do Bloop World

> "O segredo é música e sons deliciosos — cada jogo com o SEU som."

Sintetizado (WebAudio) ou **gravação CC0** (seção 0.2), nada copiado de outros jogos/marcas. Sem o arquivo gravado, vale a síntese.
Código: `src/audio/` · audição: `scripts/dev/audio.html` · render/estatísticas: `scripts/dev/audio-render.mjs`.

---

## 0. Regras do dono (valem para todo jogo novo)

### 0.1 Música só fora do jogo · `src/audio/lugares.ts`
- Toca na **abertura**, na **sala** de espera e no **menu** ou tela de início, cada jogo com o seu tema. Jogando: **nenhuma**.
- Quem decide é a tela, num lugar só: `lugares.ts` tem a lista de telas com música e fecha a porta do barramento de Música.
  Nenhum jogo avisa nada, e `music.play()` no meio da partida só escolhe o tema da próxima tela.
- Tela nova com música: `data-musica="sala"` (ou `menu`, `abertura`) no elemento. Tela que cobre o menu e quer silêncio: `data-musica="nao"`.
- Trilha própria (Jangada, Monta & Leva) tem de sair por `audio.musicBus`, senão escapa da regra. Exceção: a Banda.
- Pausa no meio da partida não é menu: continua sem música.
- Teste: `node scripts/qa/musica.mjs [jogos]` mede o volume que sai depois da porta, na tela de início, jogando e de volta ao menu.

### 0.2 Sons gravados · `src/audio/gravados/`
- Um mp3 mono de 32 kHz por banco, com as amostras em fila, e `indice.json` dizendo onde está cada uma. Só é baixado quando um
  jogo pede um som dele (`rec: 'banco.som'` na receita). Se faltar ou demorar, toca a síntese de antes.
- Montagem: `python3 -I scripts/som/monta.py PASTA_DOS_ORIGINAIS [banco]`; o corte e a mistura de cada som estão em `scripts/som/receitas.py`.
- Teste: `node scripts/qa/sons.mjs [bancos]` mede pico, volume, estalo no começo e no fim, emenda dos laços e repetição.
- Passos: `stepSound(piso, volume, pé, andar)` e `FpSteps` (`src/3d/fpkit/steps.ts`). O sorteio nunca repete as duas últimas amostras.

**Origem e licença.** Todas são gravações do Freesound com licença **CC0 1.0** (domínio público), obtidas pelo conjunto de dados
FSD50K (Fonseca e outros, Zenodo 4060432), que traz a licença e o autor de cada uma. A licença foi conferida nesses metadados
oficiais, clipe por clipe. A página do Freesound **não** foi aberta: o site pede que robôs não entrem. Os endereços estão aí para conferência.

| Banco | Freesound | Título | Autor | Licença |
|---|---|---|---|---|
| passos | https://freesound.org/s/30934/ | mud of jungle footsteps by paul.wav | aust_paul | CC0 1.0 |
| passos | https://freesound.org/s/127955/ | Running on grass with wet feet.aif | nathanaelsams | CC0 1.0 |
| passos | https://freesound.org/s/187381/ | Foley Snow Footsteps .wav | jamesrodavidson | CC0 1.0 |
| passos | https://freesound.org/s/219303/ | running on metal.wav | laurenmartin236 | CC0 1.0 |
| passos | https://freesound.org/s/234855/ | Footsteps_Carpet.wav | mlsulli | CC0 1.0 |
| passos | https://freesound.org/s/249930/ | running through a puddle | hintringer | CC0 1.0 |
| passos | https://freesound.org/s/264470/ | Footsteps Undergrowth 01 | aglinder | CC0 1.0 |
| passos | https://freesound.org/s/272547/ | lino_11c_sneakers_run.wav | sturmankin | CC0 1.0 |
| passos | https://freesound.org/s/273115/ | paving_11c_sneakers_run.wav | sturmankin | CC0 1.0 |
| passos | https://freesound.org/s/273406/ | wood_11c_sneakers_run.wav | sturmankin | CC0 1.0 |
| passos | https://freesound.org/s/278925/ | soil_11c_sneakers_run.wav | sturmankin | CC0 1.0 |
| passos | https://freesound.org/s/278930/ | soil_17c_boots_run.wav | sturmankin | CC0 1.0 |
| passos | https://freesound.org/s/316571/ | Water_Paddle_med_000.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316577/ | Water_Paddle_soft_021.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316579/ | Water_Paddle_med_017.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316582/ | Water_Paddle_med_016.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316584/ | Water_Paddle_soft_020.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316589/ | Water_Paddle_med_004.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316597/ | Water_Paddle_soft_024.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/316598/ | Water_Paddle_soft_023.wav | EpicWizard | CC0 1.0 |
| passos | https://freesound.org/s/346692/ | Body fall_04.wav | Adam_N | CC0 1.0 |
| passos | https://freesound.org/s/346693/ | Body fall_03.wav | Adam_N | CC0 1.0 |
| passos | https://freesound.org/s/346694/ | Body fall_02.wav | Adam_N | CC0 1.0 |
| passos | https://freesound.org/s/346695/ | Body fall_01.wav | Adam_N | CC0 1.0 |
| passos | https://freesound.org/s/401346/ | SFX_Steps_Gravel_Run.wav | GiocoSound | CC0 1.0 |
| passos | https://freesound.org/s/406757/ | WaterVariations-004.wav | kretopi | CC0 1.0 |
| passos | https://freesound.org/s/406771/ | WaterVariations-018.wav | kretopi | CC0 1.0 |
| passos | https://freesound.org/s/406774/ | WaterVariations-015.wav | kretopi | CC0 1.0 |
| passos | https://freesound.org/s/411148/ | running in grass | ETM654 | CC0 1.0 |
| passos | https://freesound.org/s/421134/ | Footstep_Metal_1.wav | GiocoSound | CC0 1.0 |
| passos | https://freesound.org/s/421147/ | Footstep_Metal_Crouch_1.wav | GiocoSound | CC0 1.0 |
| blocos | https://freesound.org/s/104001/ | Wood_Knocks_4.aif | RutgerMuller | CC0 1.0 |
| blocos | https://freesound.org/s/187381/ | Foley Snow Footsteps .wav | jamesrodavidson | CC0 1.0 |
| blocos | https://freesound.org/s/207125/ | CrunchingThroughLeaves.wav | ahill86 | CC0 1.0 |
| blocos | https://freesound.org/s/207824/ | Thump.wav | Macif | CC0 1.0 |
| blocos | https://freesound.org/s/245410/ | breaking glass.wav | Spankous | CC0 1.0 |
| blocos | https://freesound.org/s/264470/ | Footsteps Undergrowth 01 | aglinder | CC0 1.0 |
| blocos | https://freesound.org/s/278930/ | soil_17c_boots_run.wav | sturmankin | CC0 1.0 |
| blocos | https://freesound.org/s/369981/ | Stone dropping to ground_northern87 | northern87 | CC0 1.0 |
| blocos | https://freesound.org/s/386113/ | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short | ldezem | CC0 1.0 |
| blocos | https://freesound.org/s/386114/ | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short v2 | ldezem | CC0 1.0 |
| blocos | https://freesound.org/s/386117/ | Anvil - Lokomo A 100 kg - Forging hot steel 1 time short | ldezem | CC0 1.0 |
| blocos | https://freesound.org/s/386222/ | Wood - Chopping 4 | ldezem | CC0 1.0 |
| blocos | https://freesound.org/s/389692/ | Tiny Hammer on Stone.wav | meggiepie | CC0 1.0 |
| blocos | https://freesound.org/s/389793/ | Breaking Glass Window.wav | krnash | CC0 1.0 |
| blocos | https://freesound.org/s/389804/ | Shattering Glass.wav | krnash | CC0 1.0 |
| blocos | https://freesound.org/s/389805/ | Tearing Cotton Cloth.wav | krnash | CC0 1.0 |
| blocos | https://freesound.org/s/392070/ | METAL SFX & FOLEY, light metal tap with reverb (empty canister hit wit | Alexbuk | CC0 1.0 |
| blocos | https://freesound.org/s/396429/ | ClothingEquip.mp3 | SoundEffEcks | CC0 1.0 |
| blocos | https://freesound.org/s/398038/ | water splash 1 | swordofkings128 | CC0 1.0 |
| blocos | https://freesound.org/s/398039/ | water splash 2 | swordofkings128 | CC0 1.0 |
| blocos | https://freesound.org/s/401346/ | SFX_Steps_Gravel_Run.wav | GiocoSound | CC0 1.0 |
| blocos | https://freesound.org/s/404477/ | Glass Clink.wav | Trainscough5407 | CC0 1.0 |
| blocos | https://freesound.org/s/404829/ | Water splash | nilbul | CC0 1.0 |
| blocos | https://freesound.org/s/406270/ | hit - wooden 04.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406271/ | hit - wooden 03.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406272/ | hit - wooden 02.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406273/ | hit - wooden 01.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406274/ | hit - wooden 08.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406275/ | hit - wooden 07.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406276/ | hit - wooden 06.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/406277/ | hit - wooden 05.wav | Anthousai | CC0 1.0 |
| blocos | https://freesound.org/s/411148/ | running in grass | ETM654 | CC0 1.0 |
| blocos | https://freesound.org/s/427389/ | Glass Tap | zembacraftworks | CC0 1.0 |
| blocos | https://freesound.org/s/430702/ | 47. Jarrón rompiendose.wav | juanj105 | CC0 1.0 |
| menu | https://freesound.org/s/50697/ | Car Door Handle.wav | RutgerMuller | CC0 1.0 |
| menu | https://freesound.org/s/50733/ | Kitchen Drawer Close 1.wav | RutgerMuller | CC0 1.0 |
| menu | https://freesound.org/s/50734/ | Kitchen Drawer Close 2.wav | RutgerMuller | CC0 1.0 |
| menu | https://freesound.org/s/104095/ | Wooden Door Squeaking Short 3.aif  | RutgerMuller | CC0 1.0 |
| menu | https://freesound.org/s/104097/ | Wooden Door Squeaking Short 2.aif | RutgerMuller | CC0 1.0 |
| menu | https://freesound.org/s/260951/ | Spacebar | JdeB90 | CC0 1.0 |
| menu | https://freesound.org/s/404844/ | Konica c35 01a.wav | hmilleo | CC0 1.0 |
| menu | https://freesound.org/s/406274/ | hit - wooden 08.wav | Anthousai | CC0 1.0 |
| menu | https://freesound.org/s/413272/ | Door Close | Timmeh515 | CC0 1.0 |
| menu | https://freesound.org/s/413274/ | Door Slam | Timmeh515 | CC0 1.0 |
| menu | https://freesound.org/s/414763/ | Click | michorvath | CC0 1.0 |
| menu | https://freesound.org/s/425245/ | Camera shutter sound.wav | TOMPARSONS | CC0 1.0 |
| menu | https://freesound.org/s/427389/ | Glass Tap | zembacraftworks | CC0 1.0 |
| menu | https://freesound.org/s/434143/ | Cork pop.wav | mfearnley | CC0 1.0 |
| estrada | https://freesound.org/s/50890/ | car electrical window 1 button opens.wav | RutgerMuller | CC0 1.0 |
| estrada | https://freesound.org/s/50899/ | Car Keys Electrical Window Opening Switches.wav | RutgerMuller | CC0 1.0 |
| estrada | https://freesound.org/s/50903/ | car windshield wipers seamless loop 2 slow squeaky.wav | RutgerMuller | CC0 1.0 |
| estrada | https://freesound.org/s/104026/ | Tires Squeaking.aif | RutgerMuller | CC0 1.0 |
| estrada | https://freesound.org/s/164626/ | Car_horn_mid.wav | Adam_N | CC0 1.0 |
| estrada | https://freesound.org/s/237338/ | Car by slow Civic and Volvo DonFX.wav | Donmann | CC0 1.0 |
| estrada | https://freesound.org/s/237339/ | Car by slow Acura DonFX.wav | Donmann | CC0 1.0 |
| estrada | https://freesound.org/s/280204/ | traffic pass by close.wav | memuse | CC0 1.0 |
| estrada | https://freesound.org/s/387983/ | Car Door Open and Close 01.wav | DCPoke | CC0 1.0 |
| estrada | https://freesound.org/s/388565/ | Train Air Brake 02.wav | totalcult | CC0 1.0 |
| estrada | https://freesound.org/s/393663/ | WaHi Airbrakes blast.mp3 | chripei | CC0 1.0 |
| estrada | https://freesound.org/s/401554/ | SFX_Car_Engine_Inside_Start.wav | GiocoSound | CC0 1.0 |
| estrada | https://freesound.org/s/411526/ | Car door open and close.wav | happy_boozer | CC0 1.0 |
| estrada | https://freesound.org/s/411841/ | CAR PASSAGE - 1 | SamuelGremaud | CC0 1.0 |
| estrada | https://freesound.org/s/414763/ | Click | michorvath | CC0 1.0 |
| estrada | https://freesound.org/s/426021/ | Car Accident with Squeal and Crash | HoBoTrails | CC0 1.0 |
| estrada | https://freesound.org/s/431841/ | Car Horn | Audy_Leonard | CC0 1.0 |
| tempo | https://freesound.org/s/398741/ | rain - outside window.wav | Anthousai | CC0 1.0 |
| tempo | https://freesound.org/s/399326/ | thunder - thunder roll 02.wav | Anthousai | CC0 1.0 |
| tempo | https://freesound.org/s/399327/ | thunder - thunder roll 01.wav | Anthousai | CC0 1.0 |
| tempo | https://freesound.org/s/411846/ | WIND CROSSING REEDS - 2 | SamuelGremaud | CC0 1.0 |
| tempo | https://freesound.org/s/415236/ | rain_tin_roof.flac | Cheeseness | CC0 1.0 |
| agua | https://freesound.org/s/392647/ | Ambience EXT day beach medium waves splash (estoril portugal).flac | corkob | CC0 1.0 |
| agua | https://freesound.org/s/403048/ | water_forest_stream_03_l.wav | teadrinker | CC0 1.0 |
| agua | https://freesound.org/s/405137/ | Creak trickling into tiny forest cave (loopable) | Mjeno | CC0 1.0 |
| agua | https://freesound.org/s/420556/ | River_03.wav | MarcMatthewsMusic | CC0 1.0 |
| bichos | https://freesound.org/s/398736/ | birds 01.wav | Anthousai | CC0 1.0 |
| bichos | https://freesound.org/s/429181/ | Ambience : Nature South of France - 2 | SamuelGremaud | CC0 1.0 |
| bichos | https://freesound.org/s/431746/ | bird_4.wav | 0b111 | CC0 1.0 |
| cidade | https://freesound.org/s/360702/ | Large_crowd_far_away_stereo.wav | eguobyte | CC0 1.0 |
| cidade | https://freesound.org/s/387991/ | Cars Passing By 01.wav | DCPoke | CC0 1.0 |
| cidade | https://freesound.org/s/399070/ | Crowd Waiting Menin Gate 2016.wav | Stitlown | CC0 1.0 |

### 0.3 Lugar do ouvinte · `src/audio/escuta.ts` (S4, compila; ainda sem teste)
- O jogo só diz onde está quem ouve: `ouvinte.em('cabine' | 'casa' | 'caverna' | 'agua' | 'fora', { abertura: 0..1 })`.
- Ambiente e sons com posição abafam em lugar fechado; os do jogador ganham o eco do lugar; na água tudo fica surdo; botão não muda.
- Som próprio que vem de fora: `audio.fxFora()` no lugar de `audio.fxOut()`. Ligado no Mundo (caverna, água) e no Garimpo (cabine, mina, água).

### 0.4 Andamento de S1 a S6 (ordem do dono em `DONO-LOTE-3.md`)
| Item | Estado | Próximo passo |
|---|---|---|
| S1 música fora do jogo | código pronto | terminar `musica.mjs` nos jogos que faltam; medir de novo mercadinho e Monta & Leva (volume subido) |
| S5 passos | código pronto | rodar `sons.mjs` (nunca terminou) |
| S4 lugar do ouvinte | módulo pronto, ligado em 2 jogos | teste que mede agudo de fora em cada lugar; vidro da cabine em `abertura`; água e trovão do Garimpo em `fxFora()`; casa, Noites, Anomalias |
| S3, S6 gravados | bancos e pacotes prontos (`packs/comuns.ts`); cavar e quebrar terreno do Mundo já usam | ligar colocar, bater e quebrar BLOCO no Mundo (`somDoBloco`), menus e portas (`menu.*`), chuva, vento e bichos nos jogos, freada, seta, carros e cidade |
| S2 rádio | só a trava (`calarPorRadio` em `lugares.ts`) | `src/audio/radio.ts`, função única; `Radio` do Garimpo passa a usá-la |
| S12 chiado do PX | não começado | depois dos de cima |
| Amostras em mp3 para o dono | não feitas | passos por piso; quebra de bloco e menus |

---

## 1. Auditoria (antes desta mudança)

| Onde | O que existia | Problema |
|---|---|---|
| `src/core/audio.ts` | ~15 sons genéricos (click, coin, cash, hit, crack, jump, land, perfect, gem, unlock2, record, fail, tick, siren, nearMiss) + motor + **uma música generativa única** (Lá menor, 96 bpm) tocando em TODO lugar | Todos os jogos soavam iguais; a mesma música no hub, no Noites, na Cozinha, no Garimpo… |
| `src/3d/common/sfx.ts` | ~40 sons 3D genéricos (chop, thud, pop, sparkle…) | **Criava um 2º AudioContext** (fora dos barramentos, ignorava o slider/ducking); mesmo "chop" para machado e faca |
| `src/music/songs/*` | Catálogo/sintetizador da **Bloop Banda** (260 músicas, charts) | Específico do jogo de ritmo; mantido como está |
| `src/pass/music.ts`, `src/pass/ui.ts` | prévias das músicas do passe (AudioContext próprio) | ok (prévias curtas) |
| `src/home/sfx.ts`, `src/pet/sfx.ts`, `src/pet/voice.ts` | sons da Casa/Bichinho no barramento do core | ok (continuam funcionando via fachada) |
| `src/intro3d/sting.ts` | vinhetas das intros 3D (via `audio.fxOut()`) | ok |
| `src/cinema/audio.ts` | mixer próprio (música/voz/efeitos) do Cinema | ok, trilha própria |
| `src/mirror/voice-fx.ts`, `src/games/cavafala/voice.ts` | microfone (AudioContext próprio para análise) | ok |
| Ajustes | só interruptores **Som** e **Música** | sem volume |

### Por jogo (antes → identidade alvo → agora)

| Jogo | Antes | Identidade alvo | Agora |
|---|---|---|---|
| **Hub** | clique genérico, música genérica | pops de bolha, deslizar de cartas, moedas/gemas brilhando, fanfarra de presente | pacote `hub` + tema "Bolhas" (Fá maior, marimba/kalimba) + `swipe`/`open` ganchados |
| **Orbit** | sons do core (eram "os" sons do app) | synth espacial | pacote `orbit` + tema "Synth espacial" (Lá dórico, sub + sininho, arpejo 16 avos na tensão) |
| **Tubo** | core genérico | fliperama | pacote `tubo` (chip) + tema "Fliperama" (Mi mixolídio 128 bpm) |
| **Rally** | core genérico + motor | estrada | pacote `rally` (motor kart, buzina, contagem) + tema rock 144 bpm |
| **Tycoon** | core genérico | negócio | pacote `tycoon` (caixa registradora) + tema bossa com swing |
| **Cozinha** | core + 3D genéricos | chiado, faca, plim, burburinho | pacote `cozinha` (faca na tábua, chapa, campainha, timer, pratos macios) + valsa de bistrô (acordeão) + ambiente (burburinho, chiado, tilintar) |
| **Noites** | 3D genérico, quase nada | fogueira, grilos, corujas, vento; machado, toras; bichos fofos | pacote `noites` (machado em madeira, tora caindo, rangido, rosnado fofo) + tema "Fogueira e estrelas" (Ré dórico 72 bpm; noite = tambor grave + cordas) + ambiente dia/noite (passarinhos ↔ grilos/corujas/sapos, fogueira, vento) |
| **Mundo/Floresta** | `tick`/`crack` genéricos para tudo | cavar/quebrar por material, passos por chão, pássaros/vento/gotas | pacote `floresta` (dig/break/step × terra, pedra, madeira, areia, vidro/cristal, folhas, neve, metal) + tema lídio "Blocos sonhadores" + ambiente; **gancho**: cavar toca o material dominante |
| **Garimpo** | core genérico + alguns sons próprios (consertos, trovão, rádio) | diesel com RPM, hidráulico, terra, água, ouro, detector | pacote `garimpo` (motor diesel, pepita, detector, hidráulico, despejo de terra) + tema viola caipira/sanfona/zabumba + ambiente rio/pássaros |
| **Desastre** | core genérico (sirene estridente) | sirenes, tremor, vento, água — sem susto | pacote `disaster` ("ni-nó" macio, tremor grave, vento/água em loop) + tema resgate heroico (Dó menor harmônico) |
| **Voo** | core + 3D genéricos (sirene!) | sininhos de cabine, turbina, aviso de bordo | pacote `voo` (motor jato, `siren` vira **ding-dong de bordo**, cinto) + lounge lídio + zumbido de cabine |
| **Anomalias** | áudio próprio rico (zumbido, pisca-pisca, obturador, "nhac") | — | mantido; pacote só afina o clique e **desliga a música do app** |
| **Monta & Leva** | trilha e efeitos próprios | — | mantido; música do app desligada no jogo |
| **Cava & Fala** | só cliques | pá raspando, "poofs" de engenhoca | pacote `cavafala` + tema engenhocas (marimba/órgão) |
| **Cinema / TV** | mixer próprio (Cinema); TV é painel | vinhetas leves | pacote `cinema` (sem música do app) e `tv` (tema vinheta, para uso futuro) |
| **Desenha e Vira** | 3D genérico | ateliê | pacote `desenho` (lápis, "poof" mágico) + valsa caixinha de música/harpa |
| **Bloop no Lugar** | `lugar/sfx.ts` próprio | quebra-cabeça calmo | mantém os efeitos próprios; tema kalimba/piano elétrico sem bateria |
| **Pintou Ganhou** | core genérico | pop de cores | pacote `cor` + tema pop (ocarina, pluck) |
| **Caça** | core genérico | expedição | pacote `caca` (ping de radar) + tema violão/flauta/congas |
| **Estúdio** | 3D genérico | criativo | pacote `studio` + tema piano elétrico/pluck |
| **Banda** | músicas próprias (`music/songs`) | manter | mantido; música do app desligada |
| **Bichinho / Espelho** | sons próprios (painéis) | — | inalterados (usam o barramento do motor via fachada) |
| **Jangada** | (outro agente) | — | não mexido; API documentada abaixo |

---

## 2. Arquitetura

```
src/audio/
  engine.ts        AudioContext ÚNICO, barramentos, ajustes, ducking, ouvinte 3D, destravar/pausar
  dsp.ts           blocos de síntese (tone, noise, bell FM, knock ressonante, grains, envelopes, ruído em cache)
  sound.ts         pacotes, cache OfflineAudioContext + normalização de nível, limite de vozes, variação, 3D
  ambience.ts      camadas em loop + eventos aleatórios por pacote (dia/noite) e Motor (kart/diesel/hélice/jato/elétrico)
  music/inst.ts    ~30 instrumentos + 16 peças de percussão sintetizados (Karplus-Strong p/ viola/violão/harpa)
  music/player.ts  tema → Deck (agendador com antecipação), camadas por estado, melodia composta pela semente, vinhetas
  music/themes.ts  18 temas por jogo
  music/index.ts   music.play / setState / sting / pause / renderTheme (offline)
  packs/lib.ts     receitas parametrizadas (bolha, madeira, pedra, areia, vidro, fogo, grilos, vento, rio…)
  packs/*.ts       base + 22 pacotes de jogos
  glue.ts          UM lugar: game-launch / host-close / hub-show / run-end → pacote + tema + ambiente
  settings-ui.ts   sliders Volume / Música / Efeitos nos Ajustes
  hooks.ts         ajudantes dos ganchos "// AUDIO" dos jogos
  index.ts         API pública
```

**Fachadas (compatibilidade, nenhum jogo precisou mudar):**
`core/audio.ts` (`audio.click()`, `coin(n)`, `hit()`, `siren()`, `engineStart/Set/Stop`, `setIntensity`, `fxOut()`, internos
`ctx/sfxBus/musicBus/master/reverb`) e `3d/common/sfx.ts` (`sfx.chop()`, `thud()`, …) agora tocam o som do **pacote do
jogo aberto** (cai no `base` se o pacote não tiver o nome). Ex.: `sfx.chop()` = machado no Noites, faca na Cozinha.

**Barramentos:** `music → duck → master`, `sfx ← ui, amb(duck)`, `voice`; cada barramento com reverb próprio antes do
ganho (desligar a Música desliga o eco dela). `master → limitador (−10 dB, 8:1) → saída`.

**Ajustes:** `save.sound`/`save.music` (interruptores existentes) × mixer local (`localStorage['bw-audio-mix']`, por aparelho):
Volume / Música / Efeitos com curva quadrática. Sliders com ícone primeiro, rótulos reaproveitam chaves i18n existentes
(`cin.dub.volume`, `settings.music`, `settings.sound`) — nenhuma string nova.

**Ciclo de vida:** destrava no 1º toque/tecla (captura global); suspende com `visibilitychange` (o `main.ts` já cobre o
`pause`/`resume` do Capacitor via `audio.suspend/resume`); a música não "corre atrás" do tempo perdido ao voltar.

**CPU:** efeitos pré-renderizados em buffer (3 variantes por som) quando o pacote do jogo é ativado; tocar = 1
BufferSource. Música agendada 250 ms à frente num `setInterval(50ms)`; camadas desligadas não agendam notas. Máx. 28
vozes de efeito (rouba a mais antiga), máx. por som (padrão 4).

**Nível (gain staging):** cada som é normalizado no cache para um nível de referência (RMS da janela de 300 ms mais forte:
efeitos −20 dBFS, UI −25, voz −19, ambiente −26; `db` ajusta relativo) com teto de pico −1 dBFS. Temas calibrados para
~−18 LUFS crus (Noites −20, Lugar −19.5). Mixagem padrão do app (Volume 100, Música 80, Efeitos 100) medida em
**−15 a −18 LUFS integrado, pico ≤ −1 dBFS, zero clipping** (ver `audio-out/report.txt`).

---

## 3. API para jogos (inclui a Jangada)

```ts
import { sfx, music, ambience, definePack, Motor, lib } from '../../audio';

sfx.play('axe');                         // nome do pacote ativo (cai no 'base')
sfx.play('noites.owl', { pan: -0.6, db: -3, rate: 1.1 });
sfx.at('chop', x, y, z);                 // 3D (PannerNode) — atualize o ouvinte:
sfx.listener(cam.x, cam.y, cam.z, dir.x, dir.y, dir.z);
sfx.material('break', 'stone');          // dig | break | step × dirt|stone|wood|sand|glass|leaves|snow|metal
const h = await sfx.loop('disaster.windRoar'); h?.stop(1);
sfx.duck(0.5, 0.8);                      // abaixa a música (fala/aviso)

music.play('noites');                    // null = silêncio (jogo com trilha própria)
music.setState('tension');               // 'calm' | 'tension' | 'victory' — 1 chamada, transição suave
music.setState('victory', { bars: 4 });  // volta ao calm depois de 4 compassos
music.sting('win');                      // 'win' | 'lose' | 'levelup' | 'item' | 'start' no tom/timbre do tema
music.pause(); music.resume();

ambience.start('noites'); ambience.stop();
const m = new Motor({ kind: 'diesel', idle: 34, top: 78, vol: 0.1 }); m.set(acel, vel); m.stop();
```

**Pacote próprio** (ex.: Jangada) — basta registrar com o MESMO id do jogo no hub; o `glue.ts` liga pacote, tema e
ambiente sozinho quando o jogo abre:

```ts
import { definePack, lib } from '../../audio';
const { S, splash, woodHit, streamBed, windBed } = lib;
definePack({
  id: 'jangada', name: 'Jangada', theme: 'garimpo' /* ou um tema novo em music/themes.ts, ou null */,
  sounds: {
    paddle: S(splash(0.4), 0.5),
    plank: S(woodHit(260, 0.5), 0.3),
    click: S(lib.woodClick(1000, 0.4), 0.1, { bus: 'ui' }),       // sobrescreve audio.click() dentro do jogo
    sea: S(streamBed(0.3, 8), 8, { loop: true, stereo: true, bus: 'amb' }),
  },
  amb: { layers: [{ id: 'sea' }] },
});
```
Jogo **sem** pacote registrado: sons `base`, sem música do app (silêncio) — nada quebra.

Receita = `(v: V) => void` com `v.c` (contexto), `v.out`, `v.t`, `v.r()` (sorteio determinístico por variante). Use os
blocos de `dsp`/`lib`; ataques ≥ 2 ms, passa-baixa por padrão.

---

## 4. Ganchos `// AUDIO` nos jogos (para resolver merges)

| Arquivo | Linha | Mudança |
|---|---|---|
| `src/games/floresta/world/worldgame.ts` | imports | `+ import { digSound } from '../../../audio/hooks'; // AUDIO` |
| `src/games/floresta/world/worldgame.ts` | `carve()` (após `this.burst(machine ? 16 : 10, …)`) | `- audio.tick(1);` → `+ digSound(counts, machine); // AUDIO: som do material cavado …` |
| `src/hub/hub.ts` | imports | `+ import { play } from '../audio/sound'; // AUDIO` |
| `src/hub/hub.ts` | `go(i)` | `- audio.click();` → `+ play('hub.swipe'); // AUDIO: deslizar de carta …` |
| `src/hub/hub.ts` | clique de painel na barra inferior | `+ play('hub.open'); // AUDIO` (após `haptics.tap('light')`) |

Arquivos compartilhados reescritos (API idêntica): `src/core/audio.ts`, `src/3d/common/sfx.ts`.

---

## 5. Audição e verificação

- `npx vite --port 5371` → `http://localhost:5371/scripts/dev/audio.html`: um cartão por pacote com botão por som,
  "entrar no jogo" (pacote+tema+ambiente), tema por estado (calm/tension/victory), vinhetas, ambiente e motor com acelerador.
- `node scripts/dev/audio-render.mjs [themes|mixes|sounds|all]` → `audio-out/` (fora do git): `themes/<tema>.wav`
  (30 s: calm → tension → victory + vinheta), `mixes/<jogo>.wav` (20 s com música + ambiente + efeitos nos ganhos do
  app), `report.txt/json` (pico, RMS, LUFS aprox. BS.1770, clipping).

## 6. Pendências / ideias

- **TV Bloop** é painel (não dispara `game-launch`): feito — `music.pause()` ao abrir e `music.resume()` ao fechar (`src/cinema/tv.ts`).
- **Banda** e prévias do **Passe** usam AudioContext próprio: o slider de Volume não as afeta (respeitam os interruptores).
- Sons 3D posicionais: a API existe (`sfx.at` + `sfx.listener`), mas nenhum jogo atualiza o ouvinte ainda (Noites/Mundo/Garimpo seriam os primeiros).
- Mundo: passos por superfície (`sfx.material('step', …)`) e gotas de caverna (`floresta.drip` / `caveBed`) prontos, faltam ganchos no movimento/caverna.
- Garimpo: `hydraulic`, `dirtPour`, `gold`, `detectorStrong` prontos para ganchos nas máquinas/bateia.
- Noites: `axe`/`logDrop`/`growl` disponíveis por nome; hoje o jogo já soa certo via `chop`/`thunk`/`bump`.
