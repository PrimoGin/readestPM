# One shared library with ZeroTTS's generation loop and its own ggml, of which
# only the zerotts_* functions are visible: audio.cpp brings another ggml.
cmake_minimum_required(VERSION 3.16)
project(zerotts-phone CXX C)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
add_subdirectory(${ZEROTTS_SRC}/cpp ${CMAKE_BINARY_DIR}/cpp EXCLUDE_FROM_ALL)

file(WRITE ${CMAKE_BINARY_DIR}/empty.cpp "")
file(WRITE ${CMAKE_BINARY_DIR}/exports.txt "{ global: zerotts_*; local: *; };\n")
add_library(zerotts-phone SHARED ${CMAKE_BINARY_DIR}/empty.cpp)
set_target_properties(zerotts-phone PROPERTIES OUTPUT_NAME zerotts)
if(APPLE)
  # Apple's linker: the same whole archive and the same zerotts_* surface.
  # Naming the target too brings in what it links to (its ggml).
  target_link_libraries(zerotts-phone PRIVATE -Wl,-force_load,$<TARGET_FILE:zerotts> zerotts)
  target_link_options(zerotts-phone PRIVATE "-Wl,-exported_symbol,_zerotts_*")
else()
  target_link_libraries(zerotts-phone PRIVATE -Wl,--whole-archive zerotts -Wl,--no-whole-archive)
  target_link_options(zerotts-phone PRIVATE -Wl,--version-script=${CMAKE_BINARY_DIR}/exports.txt)
endif()
