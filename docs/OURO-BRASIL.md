# Ouro Truck: o mapa do Brasil

Salvo no meio do trabalho. **Ainda não se joga**: nada disto foi aberto no jogo nem fotografado; só passou no `tsc`.

## Pronto
- **Rede de rodovias**: 27 capitais (Macapá por balsa) e as cidades da travessia, 24.162 km, caminho calculado por nós e só por vias brasileiras. Está em `scripts/brasil/legs.json.gz`: traçado, número da rodovia, pontes com o rio, piso (asfalto, barro, balsa), cidades no caminho, pedágios e estados.
- **Travessia Livramento a Boa Vista, pelo meio**: 7.341 km pela nossa medida (o coordenador mediu 7.307).
- **Barro de verdade na Transamazônica** (piso anotado no OpenStreetMap): Marabá–Altamira 1 km de 510; Altamira–Itaituba 252 de 492; Itaituba–Jacareacanga 376 de 385; Jacareacanga–Humaitá 652 de 667; Humaitá–Manaus (BR-319) 417 de 702. Balsas no caminho, inclusive 11,6 km na chegada a Manaus.
- **Código em `src/ouro-app/brasil/`**: `dados.ts` (lê o arquivo), `rota.ts` (escalas), `estrada.ts` (liga ao motor de estrada), `bioma.ts` (10 paisagens; Pampa com coxilha, açude, arroz e fileira de eucalipto), `casario.ts` (casas, prédios, igreja, caixa d'água), `letras3d.ts` (nome da cidade em relevo).
- **Ganchos em `src/3d/road`, `nature` e `vis`**: `look.ts` (paisagem por lugar), `shift` (a origem anda com o caminhão), lavouras de arroz e soja. Sem `look` no plano, a intenção é que tudo saia igual ao de antes: **falta provar com fotos**.

## Próximo passo, em ordem
1. Gerar `src/ouro-app/brasil/dados/rede.json` (hoje é provisório e vazio) com `scripts/brasil/3-monta.py`: baixa a altitude e compacta. Pede `numpy`, `pillow` e `shapely`. Entradas: `legs.json` (descompactar), `rede.json`, `biomas.json`, uma pasta de cache, os estados do Natural Earth (`ne_10m_admin_1_states_provinces.geojson`) e a saída. Anotar o tamanho (meta: menos de 3 MB).
2. Escrever `trevo.ts`: rodovia reta; ao lado, rotatória (centro a 47 m do eixo, raio 23 m, meia-pista 4,7 m) com o material da rodovia; alças em curva; avenida e ruas a 84, 124 e 172 m; canteiro em lombada; letras de até 3 m num pedestal com as cores do estado, viradas para quem chega; casas pelo gancho `rows`/`pecas`, conforme a população.
3. Escrever `placas.ts`: verde, letra branca, escudo da BR, seta, quilômetro real, com `retro.ts`. Depois cerca, gado (`cargo/herd.ts`), água do açude e marcos.
4. Página de teste e fotos 915x412 de Livramento, campo, placa e trevo de Rosário do Sul; medir quadro; mandar ao coordenador.
5. Ligar no jogo: juntar wip/viagem (f723456), wip/ouroapp (de25339, porta `conteudo.ts`) e wip/empresa; em `drive.ts`, três pontos pequenos em commit separado (estrada vinda de fora, limite e distância pela rota, `rebase`). Evitar `step`, `cabin`, `map/bend`, `lead`, `reversing/rearView` e `render`. Em `freight.ts`: `useTowns`, `ufOf`, e ligar `STOPS_ON` quando a estrada parar em cada coleta.
6. Pedaço curto da Transamazônica com lama e temporal. Só depois Porto Alegre e o resto.

## Escala
Normal 1:20 (travessia: uns 367 km dirigidos), Longa 1:5, Real 1:1. A pista é feita de pedaços verdadeiros, no tamanho real, escolhidos onde há curva, serra, rio e cidade; saem as retas. A placa mostra o quilômetro real.

## Fontes e licenças
- Rodovias, pontes, cidades e pedágios: **© colaboradores do OpenStreetMap, ODbL 1.0** (https://www.openstreetmap.org/copyright), extratos de https://download.openstreetmap.fr/extracts/south-america/brazil/. `legs.json.gz` e o futuro `rede.json` são base derivada: ficam sob ODbL. O jogo precisa mostrar o crédito (`credito.ts`, a fazer).
- Estados e contorno: Natural Earth, domínio público.
- Altitude: Terrain Tiles (https://registry.opendata.aws/terrain-tiles/), com crédito a SRTM/GMTED2010 (U.S. Geological Survey) e ETOPO1 (NOAA).
- Contorno dos biomas: desenho nosso, grosseiro (`biomas.json`).
- **Não usar no jogo**: os traçados do roteador de demonstração do OSRM (o servidor pede uso não comercial), que são os `rede*.json` do scratchpad, por isso não copiados; e a base BC250 do IBGE (uso comercial só com autorização escrita).

## Marcos já pesquisados
- Rosário do Sul: Ponte Marechal José de Abreu, rio Santa Maria, 1.772 m, 1969 (structurae.net; prefeitura).
- Livramento: Cerro Palomas, morro em forma de mesa perto da BR-158 (revistas.usp.br/guspsc); Parque Internacional, 1943, com obelisco (prefeitura).
- Santa Maria: Vila Belga, estação de trem e morros da Serra Geral; falta confirmar datas.
- Macapá: sem estrada para o resto do país; caminhão vai de balsa de Belém ao porto de Santana (autopapo.com.br). Proposta: porto, bilhete, mapa andando, saída do outro lado.

## Caminhão limpo (números da equipe Empresa, `care.ts`)
Limpo: gorjeta de até 8%. Sujo: farol até 45% mais fraco, vidro embaçado, até 5% mais combustível; placa ilegível rende multa.

## Ordens do dono
| Ordem | Situação |
|---|---|
| B1 mapa, cidades e capitais | dados prontos; falta altitude e o desenho |
| B2 e B11 viagem gigante pelo meio até Boa Vista (no lugar do Acre) | traçada, 7.341 km |
| B3 curvas e relevo reais | código escrito, sem teste |
| B4 biomas | código escrito, sem teste |
| B5 trevo com nome 3D | letras escritas; trevo a fazer |
| B6 casas por regra | modelos escritos, sem teste |
| B7 caminhões, volantes e pintura | outras equipes |
| B8 caminhão limpo | regra com a Empresa |
| B9 multa barra na divisa | a fazer; regra `canCross` da Empresa |
| B10 comboio e viagem aleatória | a fazer |
| B12 só BRs famosas; Rio por Copacabana | rede feita; conferir se passa mesmo na orla |
| B13 mural com 5 fretes | Empresa; o mapa deve dar ao menos 1 destino curto por cidade |
| B14 várias coletas | formato `Job.via` combinado; estrada a fazer |
| B15 Transamazônica com lama | barro mapeado; física a combinar com a Viagem |
| S9 área de escape com brita | a fazer: pesquisar onde existem; física é da Viagem |
| S13 pedágio, túnel, serra e placas | a fazer; pedágios e túneis já vêm em `legs.json.gz` |
