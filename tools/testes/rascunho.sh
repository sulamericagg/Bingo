# rascunho.sh LETRA [TAM] [AMOSTRAS]: geometria e luz rapida, para olhar no jogo antes da luz final
set -e; cd "$(dirname "$0")/../.."; S=$1; T=${2:-512}; A=${3:-12}; L=jogo/assets/luz
$PY tools/assa.py uv $S > $TRAB/uv$S.txt 2>&1; grep -h "SOLTA\|SEM APOIO" $TRAB/uv$S.txt | cut -c1-120 || true
$PY tools/assa.py glb $S > $TRAB/glb$S.txt 2>&1 & $PY tools/assa.py luz $S lamp $T $A >/dev/null 2>&1 & $PY tools/assa.py luz $S ceu $T $A >/dev/null 2>&1 & wait
$PY tools/limpa_luz.py $L $T $S; cp $TRAB/$S.glb jogo/assets/modelos/$S.glb; echo FIM $S
