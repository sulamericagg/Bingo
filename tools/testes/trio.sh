#!/bin/bash
# trio.sh CP [porta]: robo do rio nas tres dificuldades a partir de um ponto, ao mesmo tempo
for k in 0 1 2; do timeout 58 node rio.cjs $k $1 $((${2:-8600}+k)) > $TRAB/t$k.txt 2>&1 & done; wait; grep -H -v "^ok" $TRAB/t[0-2].txt | sed 's/[^ ]*\/[0-9.-]*\/[^ ]* //g;s/.*scratchpad.//'
