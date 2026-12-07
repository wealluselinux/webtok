#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ -z "${ANDROID_HOME:-}" ]; then
  echo "ANDROID_HOME is not set. Run inside a Nix shell or export ANDROID_HOME." >&2
  exit 1
fi

BUILD_TOOLS="$ANDROID_HOME/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"

if [ ! -d "$BUILD_TOOLS" ] || [ ! -f "$ANDROID_JAR" ]; then
  echo "Missing Android SDK 34 platform or build-tools 34.0.0 under $ANDROID_HOME" >&2
  exit 1
fi

rm -rf build
mkdir -p build/gen build/classes build/dex

"$BUILD_TOOLS/aapt2" compile --dir res -o build/res.zip
"$BUILD_TOOLS/aapt2" link \
  -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml \
  -A assets \
  --java build/gen \
  -o build/unsigned.apk \
  build/res.zip \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code 4 \
  --version-name 3.0.0

javac -source 11 -target 11 -classpath "$ANDROID_JAR" -d build/classes \
  $(find src -name '*.java') build/gen/com/webtok/app/R.java

"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 24 --output build/dex \
  $(find build/classes -name '*.class')

(cd build/dex && zip -q -u ../unsigned.apk classes.dex)

"$BUILD_TOOLS/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

if [ ! -f webtok-release.keystore ]; then
  keytool -genkeypair -v \
    -keystore webtok-release.keystore \
    -alias webtok \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass webtok123 \
    -keypass webtok123 \
    -dname "CN=Web Tok, OU=Mobile, O=Web Tok, L=Web, S=Web, C=US"
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks webtok-release.keystore \
  --ks-key-alias webtok \
  --ks-pass pass:webtok123 \
  --key-pass pass:webtok123 \
  --out webtok.apk \
  build/aligned.apk

"$BUILD_TOOLS/apksigner" verify --verbose webtok.apk
ls -lh webtok.apk
