#!/usr/bin/env bash
# Собирает APK из папки ../hangman.
# Нужны: JDK, BUILD_TOOLS (Android build-tools), PLATFORM_JAR (android.jar),
# KEYSTORE и KEYSTORE_PASS_FILE. Ключ в репозиторий не кладём: обновления должны быть подписаны тем же ключом.
set -euo pipefail
cd "$(dirname "$0")"
: "${BUILD_TOOLS:?}" "${PLATFORM_JAR:?}" "${KEYSTORE:?}" "${KEYSTORE_PASS_FILE:?}"
CODE=${VERSION_CODE:-2} NAME=${VERSION_NAME:-1.1} OUT=build
rm -rf "$OUT"; mkdir -p "$OUT"/{gen,classes,dex,assets}
cp -r ../hangman/{index.html,style.css,game.js,words.js,fonts,icons,manifest.webmanifest} "$OUT/assets/"
"$BUILD_TOOLS/aapt2" compile --dir res -o "$OUT/res.zip"
"$BUILD_TOOLS/aapt2" link -o "$OUT/base.apk" -I "$PLATFORM_JAR" --manifest AndroidManifest.xml --java "$OUT/gen" \
  -A "$OUT/assets" --min-sdk-version 24 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAME" "$OUT/res.zip"
javac -nowarn -source 11 -target 11 -encoding UTF-8 -classpath "$PLATFORM_JAR" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java')
"$BUILD_TOOLS/d8" --release --min-api 24 --lib "$PLATFORM_JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q ../base.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$KEYSTORE_PASS_FILE" --out "$OUT/viselitsa.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT/viselitsa.apk"
