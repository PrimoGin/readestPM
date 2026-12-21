#!/usr/bin/env bash
# The three offline-voice engines for readestPM on iOS (run on macOS):
#   audiocpp    VieNeu-TTS v3 Turbo (audio.cpp)
#   onnxruntime VieNeu-TTS v3 Nano and ZeroTTS's codec (Microsoft's iOS build)
#   zerotts     ZeroTTS's generation loop
# Each becomes <out>/Frameworks/<name>.framework/<name>, the place
# crates/vieneu-tts/src/service.rs opens it from inside the app. The app does
# not link them: they are loaded when a voice is first used, like the .so
# files of the Android build.
# ios-engines.sh <out dir>
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
crate="$here/../src-tauri/crates/vieneu-tts"
out=$(mkdir -p "$1" && cd "$1" && pwd)
arch=armv8.2-a+dotprod+fp16
ort=${ONNXRUNTIME:-1.22.0}
min=16.4

frameworks="$out/Frameworks"
mkdir -p "$frameworks"

wrap() { # wrap <name> <dylib>
  local name=$1 lib=$2 dir="$frameworks/$1.framework"
  rm -rf "$dir"
  mkdir -p "$dir"
  cp -L "$lib" "$dir/$name"
  install_name_tool -id "@rpath/$name.framework/$name" "$dir/$name"
  cat > "$dir/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleExecutable</key><string>$name</string>
  <key>CFBundleIdentifier</key><string>com.primogin.readest.$name</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$name</string>
  <key>CFBundlePackageType</key><string>FMWK</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleSupportedPlatforms</key><array><string>iPhoneOS</string></array>
  <key>MinimumOSVersion</key><string>$min</string>
</dict>
</plist>
PLIST
  echo "$name:"
  file "$dir/$name"
  otool -L "$dir/$name"
  ls -l "$dir/$name"
}

if [ ! -f "$out/libaudiocpp.dylib" ]; then
  IOS=1 "$crate/build-audiocpp.sh" "$out" "$arch"
fi
if [ ! -f "$out/libzerotts.dylib" ]; then
  IOS=1 "$crate/build-zerotts.sh" "$out" "$arch"
fi
strip -x "$out/libaudiocpp.dylib" "$out/libzerotts.dylib" || true
wrap audiocpp "$out/libaudiocpp.dylib"
wrap zerotts "$out/libzerotts.dylib"

# ONNX Runtime: Microsoft publishes the iOS build as the onnxruntime-c pod.
# Its framework is a static library; ort loads ONNX Runtime at run time, so it
# is linked here into a dylib that keeps only OrtGetApiBase visible.
if [ ! -f "$out/libonnxruntime.dylib" ]; then
  zip="$out/onnxruntime-c-$ort.zip"
  # 21/12/2026: this host's certificate did not match its name, so the
  # download fails. Without ONNX Runtime the build goes on with Turbo only;
  # the Nhẹ and ZeroTTS voices then say their engine is missing.
  if curl -fsSL --retry 3 -o "$zip" "https://download.onnxruntime.ai/pod-archive-onnxruntime-c-$ort.zip"; then
    shasum -a 256 "$zip"
    rm -rf "$out/ort" && mkdir -p "$out/ort" && unzip -q "$zip" -d "$out/ort"
    bin=$(find "$out/ort" -path '*ios-arm64/onnxruntime.framework/onnxruntime' -type f | head -1)
    [ -n "$bin" ] || { find "$out/ort" -maxdepth 4; echo "no ios-arm64 onnxruntime in the pod" >&2; exit 1; }
    file "$bin"
    if file "$bin" | grep -q 'dynamically linked shared library'; then
      cp "$bin" "$out/libonnxruntime.dylib"
    else
      xcrun -sdk iphoneos clang++ -arch arm64 -miphoneos-version-min="$min" -dynamiclib \
        -o "$out/libonnxruntime.dylib" \
        -Wl,-force_load,"$bin" -Wl,-exported_symbol,_OrtGetApiBase -Wl,-dead_strip \
        -framework Foundation -framework CoreML -framework Accelerate -lc++ -lz
    fi
  else
    echo "::warning::ONNX Runtime for iOS not downloaded: the Nhẹ and ZeroTTS voices will not work in this build"
  fi
fi
if [ -f "$out/libonnxruntime.dylib" ]; then
  wrap onnxruntime "$out/libonnxruntime.dylib"
fi
