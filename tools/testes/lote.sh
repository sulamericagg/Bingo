#!/bin/bash
# roda o robo do rio nas tres dificuldades, jogando e parado, ao mesmo tempo
S=${TRAB:-/tmp}; for d in 0 1 2; do timeout 110 node rio.cjs $d ${1:-rio} 847$d > $S/r$d.txt 2>&1 & timeout 100 node rio.cjs $d ${1:-rio} 848$d parado > $S/p$d.txt 2>&1 & done; wait; cat $S/r?.txt; tail -qn 1 $S/p?.txt
