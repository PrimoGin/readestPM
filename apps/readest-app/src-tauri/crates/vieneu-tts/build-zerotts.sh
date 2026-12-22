#!/usr/bin/env bash
# Builds the part of ZeroTTS that makes its audio codes, as one shared library.
# build-zerotts.sh <out dir> [-march value, e.g. armv8.2-a+dotprod+fp16]
# Cross-compiles for Android when NDK_HOME is set, for iOS (arm64, a .dylib)
# when IOS=1 on macOS.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
out=$(mkdir -p "$1" && cd "$1" && pwd)
arch=${2:-}
rev=caf0b23
src=${ZEROTTS_SRC:-$out/ZeroTTS}

if [ ! -d "$src" ]; then
  git clone -q https://github.com/zeroweight-ai/ZeroTTS "$src"
  git -C "$src" checkout -q "$rev"
  git -C "$src" submodule update -q --init cpp/vendor-ggml
fi

flags=()
if [ -n "${NDK_HOME:-}" ]; then
  flags=(
    -DCMAKE_TOOLCHAIN_FILE="$NDK_HOME/build/cmake/android.toolchain.cmake"
    -DANDROID_ABI=arm64-v8a
    -DANDROID_PLATFORM=android-26
    -DANDROID_STL=c++_static
    # Android 15+ phones may use 16 KB pages.
    -DCMAKE_SHARED_LINKER_FLAGS=-Wl,-z,max-page-size=16384
  )
fi
if [ "${IOS:-}" = 1 ]; then
  flags=(
    -DCMAKE_SYSTEM_NAME=iOS
    -DCMAKE_OSX_SYSROOT=iphoneos
    -DCMAKE_OSX_ARCHITECTURES=arm64
    -DCMAKE_OSX_DEPLOYMENT_TARGET=16.4
    -DCMAKE_PROJECT_INCLUDE_BEFORE="$(cd "$(dirname "$0")" && pwd)/ios-shims.cmake"
    -DGGML_METAL=OFF
  )
fi
if [ -n "$arch" ]; then flags+=(-DGGML_CPU_ARM_ARCH="$arch"); fi

cmake -S "$here/zerotts" -B "$out/build-zerotts" -G Ninja \
  -DZEROTTS_SRC="$src" \
  -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF \
  -DGGML_NATIVE=OFF \
  -DGGML_OPENMP=OFF \
  ${flags[@]+"${flags[@]}"}
cmake --build "$out/build-zerotts" --target zerotts-phone
if [ "${IOS:-}" = 1 ]; then
  cp -L "$out/build-zerotts/libzerotts.dylib" "$out/libzerotts.dylib"
else
  cp "$out/build-zerotts/libzerotts.so" "$out/libzerotts.so"
fi
