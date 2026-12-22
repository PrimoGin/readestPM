# Included before every project() when building the voice engines for iOS
# (CMAKE_PROJECT_INCLUDE_BEFORE in build-audiocpp.sh, build-zerotts.sh).
# sentencepiece, inside audio.cpp, calls set_xcode_property when it builds for
# iOS, a macro of the ios-cmake toolchain this build does not use; it only
# names its command-line tools, which are not built here.
if(NOT COMMAND set_xcode_property)
  macro(set_xcode_property)
  endmacro()
endif()
