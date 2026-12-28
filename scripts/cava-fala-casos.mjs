/**
 * CAVA & FALA — casos de fala infantil (falado → esperado) para medir o reconhecedor.
 *
 * Escritos à mão a partir dos processos fonológicos comuns do português brasileiro entre ~3 e 7 anos
 * (e do que o reconhecedor de voz costuma transcrever quando ouve isso):
 *   encontro reduzido (trator→tator) · r/l trocados (barata→balata, claro→craro) · r sumido (jacaré→jacaé)
 *   sílaba engolida (helicóptero→licóptero) · k/t e g/d (carro→tarro, gato→dato) · ch/x→s, j→z (chuva→suva)
 *   lh→i (coelho→coeio) · sonora→surda (vaca→faca) · troca de ordem (estômago→estogamo) · final cortado
 *   palavra quebrada ou "corrigida" pelo reconhecedor (trampolim→trampo lindo).
 * NÃO são gravações: é uma lista escrita. O teste com criança e microfone de verdade continua necessário.
 *
 * Grupo A = usado para ajustar os pesos. Grupo B = escrito junto, mas só para conferir (não ajustar por ele).
 */
const L = (s) =>
  s.trim().split('\n').flatMap((l) => {
    const [exp, says] = l.split(':');
    return says.split(',').map((x) => ({ falado: x.trim(), esperado: exp.trim() }));
  });
export const A = L(`
trampolim: trapuline, tampolim, trampulim, trapolim, trampo lindo, tapoim
cachorro: catorro, cachoro, tachorro, cassorro, caiorro
gato: dato, gatu, cato
cavalo: tavalo, cavaio, cafalo
vaca: baca, vata
coelho: coeio, toelho, coelo, cuelho
elefante: efante, elefanti, elefate, lefante
girafa: zirafa, dirafa, gilafa, girrafa
macaco: matato, macato, bacaco
jacaré: zacaré, jacalé, jacaé, jatalé
borboleta: boboleta, brobuleta, bolboleta, barboleta
passarinho: passalinho, passaínho, patarinho, pasarinho
galinha: dalinha, galina, calinha
tubarão: tubalão, tuba rão, tubaão, chubarão
baleia: baêa, balea, paleia
dinossauro: dinossalo, dinosauro, inossauro, dinossau, tinossauro
dragão: dagão, dadão, dlagão, dragon
unicórnio: unicónio, uni corno, nicórnio, unicorni
fantasma: fatasma, fantama, pantasma
monstro: mosto, monsto, montro
robô: lobô, obô, robo o, hobô
sereia: seleia, sereira, cereia
carro: calo, tarro, caro, cahro
caminhão: caminão, taminhão, camião, caninhão
avião: avilão, abião, afião, aviaum
helicóptero: licóptero, helicópito, elicópitero, helicópteo, eli cóptero
foguete: foguéti, fodete, fuguete, poguete
bicicleta: bicleta, biciqueta, bicicreta, bissicleta, bici teta
motocicleta: motocicreta, motociqueta, moto cicleta
trator: tator, trato, tlator, tartor
trem: tem um trem, tlem, trein
barco: baco, balco, barcu
submarino: sumarino, submalino, subimarino
ônibus: ôlibus, onibu, omibus
castelo: casteio, catelo, castero, castelu
escorregador: escolegador, corregador, escorregadô, escorrega dor
piscina: picina, pissina, pixina, pincina
ponte: pote, ponti, bonte
escada: iscada, cada escada, escata
sorvete: sovete, solvete, sorveti, sorbete
chocolate: socolate, cholate, chocoiate, chicolate
pizza: pitza, piza, pítisa
hambúrguer: ambugue, hambuguer, amburgue, hamburgui
melancia: melanxia, melansia, menancia, melacia
abacaxi: abacachi, bacaxi, abacassi, abataxi
morango: molango, morando, moango
banana: banada, manana, panana
árvore: álvore, avre, arvre, árvole
flor: frô, for, flô, fror
estrela: estela, istrela, estrera, strela
boneca: poneca, boneta, bodeca
guarda-chuva: guarda suva, guada chuva, garda chuva, gualda-chuva
espada: ispada, espata, pada espada
canhão: tanhão, cãião, canhaum, canião
coroa: coloa, toroa, croa
geladeira: deladeira, gelateira, geladela, zeladeira
televisão: televizão, tevisão, telefisão, telezão
computador: computado, tomputador, compu tador, contador computador
cadeira: cadela cadeira, tadeira, cadera, cateira
violão: biolão, viulão, violaum
tartaruga: tataruga, taitaruga, tartaluga, tataluga
`);
export const B = L(`
aranha: alanha, arãia, aranna
abelha: abeia, abela, apelha
joaninha: zoaninha, joanina, juaninha
formiga: fomiga, formida, fromiga, furmiga
cobra: coba, cobla, tobra
sapo: chapo, sabo
porco: poco, polco
pato: bato, patu
pinguim: pinduim, pinguin, pimguim, piguim
polvo: povo, porvo, polfo
golfinho: gofinho, golfio, gorfinho
leão: eão, leaum, lião
tigre: tigue, tigle, tíguere
zebra: zeba, zebla, sebra
urso: uso, ulso, urço
coruja: coluja, coruza, toruja
papagaio: papadaio, papagaiu, pagaio
caranguejo: calanguejo, caranguezo, carangueijo
morcego: mocego, morxego, molcego
lagartixa: lagatixa, largatixa, ladartixa, lagartissa
hipopótamo: popótamo, hipopota, ipopótomo, hipopótimo
rinoceronte: inoceronte, rinoxeronte, rinoceonte
crocodilo: cocodilo, corcodilo, clocodilo, crocrodilo
fada: fata, pada fada
bruxa: buxa, bluxa, brucha
pirata: pilata, piata, pirada
princesa: pincesa, plincesa, princeza, pintesa
astronauta: astonauta, atronalta, astronalta
super herói: supe herói, super elói, supereroi
bombeiro: bombelo, bobeiro, pompeiro
ambulância: ambulança, bulância, ambulanxia, ambulânça
escavadeira: iscavadeira, cavadeira, escafadeira, escavadela
skate: isqueite, esqueiti, iskeiti
moto: noto, motu
navio: naviu, nafio, nabio
nave espacial: nave ispacial, navi espaciau, nave pacial
disco voador: dico voador, disco voadô, disco foador
casa: cassa, caza, tasa
torre: tore, tohi, tole
farol: farou, falol, faró
iglu: igulu, iguilu, igru
barraca: balaca, baraca, barata barraca
balanço: balancho, balaço, malanço
carrossel: carocel, calossel, carrocel
gangorra: gangola, cangorra, gandorra
roda gigante: roda zigante, loda gigante, roda gicante
cama: tama, camma
mesa: meza, messa
sofá: xofá, sufá
fogão: fodão, pogão, fogaum
bolo: polo, bolu
pirulito: piulito, pilulito, pirolito, piluito
brigadeiro: bigadeiro, brigadelo, brigadero, bligadeiro
pipoca: pipota, bipoca, pipóca
cachorro quente: catorro quente, cachoro quente, cachorro tente
batata frita: batata fita, patata frita, batata flita
biscoito: bicoito, biscoto, briscoito
cenoura: cenora, senola, xenoura
maçã: massã, maxã, baçã
laranja: lalanja, laranza, raranja
uva: uba, ufa
queijo: teijo, queizo, quejo
girassol: zirassol, girasol, gilassol
cogumelo: cogumelu, togumelo, gogumelo, cogumero
vulcão: vucão, vulção, fulcão, vurcão
nuvem: nuve, nufem, nuvi
arco-íris: arco íes, alco íris, aco íris, arco iri
montanha: motanha, montania, montana
presente: pesente, plesente, prezente
bola: pola, bora, boia bola
chapéu: sapéu, chapel, xapéu
óculos: óclus, ócuios, oclos
relógio: lelógio, reloso, relójo, elógio
tesouro: tisoro, tesolo, tessouro
escudo: iscudo, estudo, escuto
martelo: matelo, maltelo, marterro
vassoura: bassoura, vassola, vaçoura
chave: save, chavi, xave
livro: livo, livlo, lifro
lanterna: latena, lantena, lanteina
ventilador: ventiladô, vetilador, fentilador, ventilado
guitarra: guitala, quitarra, gitara
tambor: tambô, tabor, tampor
piano: pianu, biano
microfone: micofone, miclofone, microponi
boneco de neve: boneco de nevi, poneco de neve, bodeco de neve
`);
if (process.argv[1]?.endsWith('cava-fala-casos.mjs')) console.log('A', A.length, 'B', B.length, 'total', A.length + B.length);
