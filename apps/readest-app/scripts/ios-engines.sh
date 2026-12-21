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
# ONNX Runtime for iOS. Microsoft's onnxruntime-c pod host did not match its
# certificate on 21/12/2026, so (Sơn's choice) this takes the same version
# built by sherpa-onnx's author: huggingface.co/csukuangfj/ios-onnxruntime,
# folder $ort/onnxruntime.xcframework/ios-arm64. Each file is checked against
# the SHA-256 that Hugging Face lists for it, and the sums are printed.
# The static library is linked here into a dylib that keeps only
# OrtGetApiBase visible, for ort to load at run time. Only the parts that
# OrtGetApiBase reaches are linked.
hf_repo=csukuangfj/ios-onnxruntime
fetch_onnxruntime() {
  local dir="$ort/onnxruntime.xcframework/ios-arm64"
  rm -rf "$out/ort" && mkdir -p "$out/ort"
  curl -fsSL --retry 3 -o "$out/ort/list.json" \
    "https://huggingface.co/api/models/$hf_repo/tree/main/$dir?recursive=true" || return 1
  python3 - "$out/ort/list.json" > "$out/ort/files.txt" <<'LIST'
import json, sys
for item in json.load(open(sys.argv[1])):
    if item.get("type") == "file":
        lfs = item.get("lfs") or {}
        print(item["path"], lfs.get("oid", "-"))
LIST
  cat "$out/ort/files.txt"
  [ -s "$out/ort/files.txt" ] || return 1
  while read -r path sum; do
    mkdir -p "$out/ort/$(dirname "$path")"
    curl -fsSL --retry 3 -o "$out/ort/$path" "https://huggingface.co/$hf_repo/resolve/main/$path" || return 1
    got=$(shasum -a 256 "$out/ort/$path" | cut -d' ' -f1)
    echo "$got  $path"
    if [ "$sum" != "-" ] && [ "$got" != "$sum" ]; then
      echo "checksum mismatch for $path" >&2
      return 1
    fi
  done < "$out/ort/files.txt"
}

# That ONNX Runtime calls KleidiAI's kernels (MLAS, USE_KLEIDIAI) without
# carrying them: build the version ONNX Runtime 1.22.0 pins in cmake/deps.txt,
# from ARM's own release, checked against the SHA-1 written there.
kai_version=1.4.0
kai_sha1=22d3b57b54a61c194ab256ff11b0353a3b220244
build_kleidiai() {
  local tar="$out/kleidiai-$kai_version.tar.gz"
  curl -fsSL --retry 3 -o "$tar" \
    "https://github.com/ARM-software/kleidiai/archive/refs/tags/v$kai_version.tar.gz" || return 1
  echo "$kai_sha1  $tar" | shasum -a 1 -c - || return 1
  rm -rf "$out/kleidiai-src" && mkdir -p "$out/kleidiai-src"
  tar xzf "$tar" -C "$out/kleidiai-src" --strip-components 1
  cmake -S "$out/kleidiai-src" -B "$out/build-kleidiai" -G Ninja \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_SYSTEM_NAME=iOS \
    -DCMAKE_OSX_SYSROOT=iphoneos \
    -DCMAKE_OSX_ARCHITECTURES=arm64 \
    -DCMAKE_OSX_DEPLOYMENT_TARGET="$min" \
    -DKLEIDIAI_BUILD_TESTS=OFF \
    -DKLEIDIAI_BUILD_BENCHMARK=OFF || return 1
  cmake --build "$out/build-kleidiai" --target kleidiai || return 1
}

if [ ! -f "$out/libonnxruntime.dylib" ]; then
  if fetch_onnxruntime && build_kleidiai; then
    kai=$(find "$out/build-kleidiai" -name 'libkleidiai.a' | head -1)
    [ -n "$kai" ] || { echo "no libkleidiai.a" >&2; exit 1; }
    bin=$(find "$out/ort" -type f \( -name '*.a' -o -name onnxruntime \) -size +1M | head -1)
    [ -n "$bin" ] || { find "$out/ort"; echo "no ONNX Runtime library in $hf_repo/$ort" >&2; exit 1; }
    file "$bin"
    if file "$bin" | grep -q 'dynamically linked shared library'; then
      cp "$bin" "$out/libonnxruntime.dylib"
    else
      xcrun -sdk iphoneos clang++ -arch arm64 -miphoneos-version-min="$min" -dynamiclib \
        -o "$out/libonnxruntime.dylib" \
        -Wl,-u,_OrtGetApiBase "$bin" "$kai" -Wl,-exported_symbol,_OrtGetApiBase -Wl,-dead_strip \
        -framework Foundation -framework CoreML -framework Accelerate -lc++ -lz
    fi
  else
    echo "::warning::ONNX Runtime for iOS not downloaded: the Nhẹ and ZeroTTS voices will not work in this build"
  fi
fi
if [ -f "$out/libonnxruntime.dylib" ]; then
  wrap onnxruntime "$out/libonnxruntime.dylib"
fi
