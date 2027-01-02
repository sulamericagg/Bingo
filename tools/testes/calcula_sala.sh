# calcula_sala.sh LETRA : geometria, luz e ambiente de uma sala. Precisa de TRAB (pasta de trabalho) e PY (python com bpy, numpy, opencv, scipy).
set -e; cd "$(dirname "$0")/../.."; S=$1; L=jogo/assets/luz
$PY tools/assa.py uv $S > $TRAB/uv$S.txt 2>&1; grep -h "CHUMBA\|SOLTA\|SEM APOIO" $TRAB/uv$S.txt | cut -c1-120 || true
$PY tools/assa.py glb $S > $TRAB/glb$S.txt 2>&1; cp $TRAB/$S.glb $TRAB/novo_$S.glb
$PY tools/assa.py luz $S lamp 2048 64 >/dev/null 2>&1; $PY tools/assa.py luz $S ceu 2048 48 >/dev/null 2>&1
$PY tools/limpa_luz.py $L 2048 $S >/dev/null 2>&1; $PY tools/ambiente.py $S $L >/dev/null 2>&1
cp $TRAB/novo_$S.glb jogo/assets/modelos/$S.glb; $PY tools/imas.py | tail -1 | cut -c1-200; echo FIM $S
