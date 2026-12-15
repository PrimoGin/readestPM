#!/usr/bin/env bash
# Builds audio.cpp with only the VieNeu model, as one shared library.
# build-audiocpp.sh <out dir> <-march value, e.g. armv8.2-a+dotprod+fp16>
# Cross-compiles for Android when NDK_HOME is set.
set -euo pipefail

out=$(mkdir -p "$1" && cd "$1" && pwd)
arch=$2
rev=2fbd1e2c7312761411b8d46499dbe0c43019d314
src=${AUDIOCPP_SRC:-$out/audio.cpp}

if [ ! -d "$src" ]; then
  git init -q "$src"
  git -C "$src" fetch -q --depth 1 https://github.com/0xShug0/audio.cpp "$rev"
  git -C "$src" checkout -q FETCH_HEAD
fi

android=()
if [ -n "${NDK_HOME:-}" ]; then
  android=(
    -DCMAKE_TOOLCHAIN_FILE="$NDK_HOME/build/cmake/android.toolchain.cmake"
    -DANDROID_ABI=arm64-v8a
    -DANDROID_PLATFORM=android-26
    -DANDROID_STL=c++_static
    # Android 15+ phones may use 16 KB pages.
    -DCMAKE_SHARED_LINKER_FLAGS=-Wl,-z,max-page-size=16384
  )
fi

cmake -S "$src" -B "$out/build" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DAUDIOCPP_MODEL_SET=custom \
  -DAUDIOCPP_MODELS=vieneu_v3_turbo \
  -DAUDIOCPP_DEPLOYMENT_BUILD=ON \
  -DAUDIOCPP_BUILD_C_API=ON \
  -DENGINE_ENABLE_OPENMP=OFF \
  -DGGML_OPENMP=OFF \
  -DENGINE_ENABLE_CUDA=OFF \
  -DENGINE_ENABLE_VULKAN=OFF \
  -DENGINE_ENABLE_NATIVE_CPU=OFF \
  -DGGML_CPU_ARM_ARCH="$arch" \
  "${android[@]}"
cmake --build "$out/build" --target audiocpp
cp -L "$out/build/bin/libaudiocpp.so" "$out/libaudiocpp.so"
