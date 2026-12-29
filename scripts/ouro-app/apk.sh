#!/bin/bash
# APK do Ouro Truck, do começo ao fim, num comando só:
#   npm run ouro:apk              teste: dinheiro cheio, "versão de teste" nos Ajustes
#   npm run ouro:apk -- --loja    versão de verdade: dinheiro normal, sem ?debug, APK e AAB (o AAB é o que a Play pede)
# A versão mora em src/ouro-app/versao.json. O arquivo sai em release/ (fora do repositório).
set -euo pipefail
cd "$(dirname "$0")/../.."
RAIZ=$PWD
export APP=ouro BLOOP_TESTE=1 ANDROID_HOME=${ANDROID_HOME:-/opt/android-sdk}
[ "${1:-}" = --loja ] && BLOOP_TESTE=0
# fila de trabalho pesado, quando a máquina tem uma
fila() { if [ -x /home/user/pesado.sh ]; then /home/user/pesado.sh "$@"; else "$@"; fi; }
campo() { node -p "require('$RAIZ/src/ouro-app/versao.json').$1"; }
VERSAO=${VERSION_NAME:-$(campo versao)}; CODIGO=${VERSION_CODE:-$(campo codigo)}; PACOTE=$(campo pacote); NOME=$(campo nome)

# a chave de assinatura nunca é copiada nem mostrada: só o caminho do arquivo passa adiante
if [ -z "${KEYSTORE_PROPS:-}" ]; then
  while read -r d; do [ -f "$d/android/keystore.properties" ] && KEYSTORE_PROPS="$d/android/keystore.properties" && break; done < <(echo "$RAIZ"; git worktree list --porcelain | sed -n 's/^worktree //p')
fi
[ -f "${KEYSTORE_PROPS:-}" ] || { echo "Falta a chave de assinatura: android/keystore.properties (ou KEYSTORE_PROPS=/caminho)"; exit 1; }
export KEYSTORE_PROPS

echo "== 1/4 jogo (o build falha se entrar qualquer coisa do outro aplicativo)"
npx tsc --noEmit -p .
fila npx vite build --logLevel warn
echo "== 2/4 projeto Android"
CAP=$(npx cap sync android 2>&1) || { echo "$CAP"; exit 1; }
echo "== 3/4 APK"
# --no-daemon: o Gradle fecha sozinho no fim, sem derrubar o de outro projeto; 9>&-: não segura a vaga da fila
if [ $BLOOP_TESTE = 0 ]; then
  if grep -rqE "__ouro|versão de teste|location\.search\.includes" dist-ouro/assets/index-*.js; then echo "ERRADO: sobrou coisa de teste no jogo"; exit 1; fi
  fila bash -c 'exec android/gradlew -p android-ouro --no-daemon -q assembleRelease bundleRelease 9>&-'
else
  fila bash -c 'exec android/gradlew -p android-ouro --no-daemon -q assembleRelease 9>&-'
fi
echo "== 4/4 conferência"
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
FEITO=android-ouro/app/build/outputs/apk/release/app-release.apk
INFO=$("$BT/aapt2" dump badging "$FEITO")
confere() { grep -q "$1" <<< "$INFO" && echo "  ok  $2" || { echo "  ERRADO: $2"; exit 1; }; }
confere "package: name='$PACOTE' versionCode='$CODIGO' versionName='$VERSAO'" "pacote $PACOTE, versão $VERSAO, código $CODIGO"
confere "application-label:'$NOME'" "nome $NOME"
"$BT/apksigner" verify --print-certs "$FEITO" | grep "SHA-256 digest" | head -1 | sed 's/^/  ok  assinado: /'
echo "  permissões: $(grep -o "uses-permission: name='[^']*" <<< "$INFO" | sed "s/.*'//" | tr '\n' ' ')"
if unzip -l "$FEITO" | grep -i bloop; then echo "  ERRADO: arquivo com nome Bloop"; exit 1; fi
if "$BT/aapt2" dump xmltree --file AndroidManifest.xml "$FEITO" | grep -iE "bloopworld|admob|gms\.ads"; then echo "  ERRADO: manifesto com coisa do outro aplicativo"; exit 1; fi
SAI=release/OuroTruck-$VERSAO-$CODIGO$([ $BLOOP_TESTE = 1 ] && echo -teste || true).apk
mkdir -p release; cp "$FEITO" "$SAI"
if [ $BLOOP_TESTE = 0 ]; then
  AAB=release/OuroTruck-$VERSAO-$CODIGO.aab
  cp android-ouro/app/build/outputs/bundle/release/app-release.aab "$AAB"
  jarsigner -verify "$AAB" 2>/dev/null | grep -q "jar verified" && echo "  ok  AAB assinado: $AAB" || { echo "  ERRADO: AAB sem assinatura"; exit 1; }
fi
echo "  o que mais pesa (dentro do APK, comprimido):"
unzip -v "$SAI" | awk '$3+0>30000{printf "    %6d KB  %s\n",$3/1024,$8}' | sort -rn | head -10
echo "pronto: $RAIZ/$SAI ($(du -h "$SAI" | cut -f1))"
