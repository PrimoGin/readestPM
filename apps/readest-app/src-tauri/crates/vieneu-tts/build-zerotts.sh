#!/usr/bin/env bash
# Builds the part of ZeroTTS that makes its audio codes, as one shared library.
# build-zerotts.sh <out dir> [-march value, e.g. armv8.2-a+dotprod+fp16]
# Cross-compiles for Android when NDK_HOME is set.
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
if [ -n "$arch" ]; then flags+=(-DGGML_CPU_ARM_ARCH="$arch"); fi

cmake -S "$here/zerotts" -B "$out/build-zerotts" -G Ninja \
  -DZEROTTS_SRC="$src" \
  -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF \
  -DGGML_NATIVE=OFF \
  -DGGML_OPENMP=OFF \
  ${flags[@]+"${flags[@]}"}
cmake --build "$out/build-zerotts" --target zerotts-phone
cp "$out/build-zerotts/libzerotts.so" "$out/libzerotts.so"
