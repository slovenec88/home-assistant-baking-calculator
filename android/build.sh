#!/usr/bin/env bash
# Requires JDK 21, Android SDK Platform 36 and Build Tools 36.0.0.
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:?Set ANDROID_HOME}"
tools="$sdk/build-tools/36.0.0"
api="$sdk/platforms/android-36/android.jar"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out"/{generated,classes,dex,assets,res} build
web=../site/public
cp "$web/languages.js" "$web/qr.js" "$web/qr-license.txt" "$web/recipes.js" "$web/method.js" "$out/assets/"
cp -r "$web/privacy" "$web/method" "$web/fonts" "$web/icons" "$out/assets/"
version=$(sed -nE 's/.*android:versionName="([^"]+)".*/\1/p' AndroidManifest.xml)
test -n "$version"
sed "s/const VERSION = .*;/const VERSION = \"$version\";/" "$web/app.js" > "$out/assets/app.js"
cat permissions.js >> "$out/assets/app.js"
cp "$web/index.html" "$out/assets/"
cp -r res/. "$out/res/"
"$tools/aapt2" compile --dir "$out/res" -o "$out/resources.zip"
"$tools/aapt2" link -I "$api" --manifest AndroidManifest.xml --java "$out/generated" -A "$out/assets" -o "$out/app.apk" "$out/resources.zip"
javac -encoding UTF-8 --release 8 -classpath "$api" -d "$out/classes" $(find src "$out/generated" -name '*.java')
jar cf "$out/code.jar" -C "$out/classes" .
"$tools/d8" --min-api 27 --lib "$api" --output "$out/dex" "$out/code.jar"
if [[ ${1:-} == --bundle ]]; then
  "$tools/aapt2" convert --output-format proto "$out/app.apk" -o "$out/proto.apk"
fi
jar uf "$out/app.apk" -C "$out/dex" classes.dex
"$tools/zipalign" -f -p 4 "$out/app.apk" "$out/aligned.apk"
"$tools/apksigner" sign --ks "${BAKE_KEYSTORE:?Set BAKE_KEYSTORE}" --ks-pass env:BAKE_PASSWORD --out build/Bake.apk "$out/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs build/Bake.apk

if [[ ${1:-} == --bundle ]]; then
  bt=${BUNDLETOOL_JAR:?Set BUNDLETOOL_JAR to bundletool-all.jar}
  mkdir "$out/base"
  (
    cd "$out/base"
    jar xf "$out/proto.apk"
    mkdir manifest dex
    mv AndroidManifest.xml manifest/
    cp "$out"/dex/*.dex dex/
    jar cMf "$out/base.zip" manifest dex res assets resources.pb
  )
  java -jar "$bt" build-bundle --modules="$out/base.zip" --output="$out/Bake.aab"
  jarsigner -keystore "$BAKE_KEYSTORE" -storepass:env BAKE_PASSWORD "$out/Bake.aab" "${BAKE_ALIAS:?Set BAKE_ALIAS}"
  jarsigner -verify "$out/Bake.aab"
  java -jar "$bt" validate --bundle="$out/Bake.aab"
  cp "$out/Bake.aab" build/Bake.aab
fi
