#!/bin/bash
# monta_abertura.sh <quadros> <quadros reserva> <saida> : Team Ross + pausa no preto + logo, com som
set -e; V=$1; R=$2; O=$3; J=$(mktemp -d); A=$(cd "$(dirname "$0")/../jogo/assets"; pwd)
for i in $(seq 1 121); do f=$(printf %04d.jpg $i); if [ -f $V/$f ]; then ln -s $V/$f $J/$f; else ln -s $R/$f $J/$f; fi; done
# quadros de tamanhos diferentes: iguala antes
mkdir $J/b; cat > $J/l.txt < /dev/null; for f in $J/*.jpg; do echo $f; done | xargs -P4 -I{} sh -c 'ffmpeg -v error -y -i {} -vf "scale=1280:720:flags=lanczos,unsharp=3:3:0.3" -q:v 1 '$J'/b/$(basename {})'
ffmpeg -v error -y -framerate 24 -i $J/b/%04d.jpg -i $A/cenas/logo.mp4 -i $A/som/vinheta.mp3 -i $A/som/logo.mp3 -filter_complex "[0:v]fade=in:0:5,fade=out:110:11,tpad=stop_duration=0.5:color=black,setsar=1,format=yuv420p[a];[1:v]setsar=1,fps=24,format=yuv420p[b];[a][b]concat=n=2:v=1[v];[3:a]adelay=5540:all=1[l];[2:a][l]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.95[s]" -map "[v]" -map "[s]" -t 10.54 -c:v libx264 -crf 19 -preset medium -c:a aac -b:a 192k -movflags +faststart $O
rm -r $J
