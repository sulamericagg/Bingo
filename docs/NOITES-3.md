# Noites 3 — mapa grande, carros construídos do zero, vida no mato

Dono, 28/12: "tem uns carros mais inúteis que eu já vi, cagado, bugado… os carros não são construídos do zero, igual o jogo de montar máquinas, que era o que eu queria… aumentar o mapa também, procedural… fazer fogueira improvisada, um monte de coisa."
Hoje: mapa de 112 m de raio; carro com 9 opções fixas (`vehicles.ts`), sem montar peça por peça.

## 1. Oficina de verdade (compartilhada: `src/3d/builder/`)
- Montar no próprio mundo, peça por peça, em 3D: grade de encaixe em todas as faces, girar em 3 eixos, espelhar, desfazer, pintar, copiar e salvar projeto. Preço e peso na hora.
- Peças: blocos (madeira, metal, vidro), cunhas e canos, **chassi feito por você**, rodas de vários tamanhos, eixo com direção, suspensão, motores (pedal, vapor a lenha, gasolina, elétrico), tanque, bateria, assentos, farol, buzina,
  caçamba, gancho, guincho, reboque; e móveis: rolamento, pistão, dobradiça, controle, botão, sensor. Fio liga controle em peça tocando nas duas.
- Física por peças: massa e centro de gravidade reais, força das rodas pelo motor, tombar, quebrar no elo mais fraco, peça solta continua existindo. Poucas rodas, torto ou pesado demais funciona mal **de um jeito divertido**, nunca trava.
- Ajuda: "montar para mim" com 8 projetos prontos que aparecem peça por peça; fantasma do encaixe; dica de ícone (falta roda, falta banco). Criança de 6 anos sai andando em 2 minutos.
- Serve também para barco, carrinho, máquina de cortar lenha, elevador. O mesmo módulo vai para Mundo, Jangada, Garimpo e o motor de criação.
- Aposentar o carro de 9 opções; projeto antigo salvo vira equivalente em peças.

## 2. Mundo grande e gerado
- Raio 600 m ou mais, em pedaços, por semente: a mesma semente dá o mesmo mapa no online. Só o que está perto é desenhado; o resto dorme mas guarda estado.
- Regiões: mata fechada, pinhal com neblina, brejo, morro de pedra, lago, campo queimado, neve. Trilhas, pontes, rios, cavernas, torre, casa velha, posto, acampamento perdido, pista de pouso.
- Perigo e recompensa crescem com a distância: motivo para fazer carro. Mapa com névoa, marcador próprio, luz do acampamento no horizonte para voltar.

## 3. Vida no mato
- **Fogueira improvisada:** juntar pedras, gravetos e folha seca, riscar a pederneira, soprar. Lenha molhada faz fumaça, chuva apaga sem cobertura. Tocha acesa nela, comida no espeto, luz que afasta bicho.
- Abrigo de galho e lona, cama de folha, filtro de água, armadilha, varal, cerca de espinho, torre de vigia, canoa, corda e tirolesa, pesca, trilha de pegadas, mochila maior.
- Cada noite tem cara própria (neblina, chuva, lua grande, uivo, apagão), com susto leve de criança.

## 4. Visual
`PADRAO-VISUAL.md` inteiro. Mão no cabo, árvore nova que cai no lado do corte, chão novo, fogo volumétrico, céu do módulo `gfx`. O fogo atual é um cone chapado: refazer.
