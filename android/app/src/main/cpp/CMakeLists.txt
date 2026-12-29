cmake_minimum_required(VERSION 3.22)
project(coachwhisper C CXX)
set(CMAKE_CXX_STANDARD 17)
include(FetchContent)
include(ExternalProject)
# whisper.cpp en una versión fija
set(WHISPER_URL https://github.com/ggml-org/whisper.cpp/archive/c331e9ca30b539cb5104150cabd654b6d6cd011c.tar.gz)
FetchContent_Declare(whisper URL ${WHISPER_URL})
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_LLAMAFILE OFF CACHE BOOL "" FORCE)
# Versión 1 (todos los celulares de 64 bits desde 2018): fp16 y producto punto
set(ARCH_BASE "armv8.2-a+fp16+dotprod")
# Versión 2 (celulares desde 2021 aprox., como el Galaxy S22): además multiplicación de matrices int8 (i8mm),
# que hace mucho más rápidas las cuentas del modelo. La app elige al abrir según lo que tenga el procesador.
set(ARCH_FAST "armv8.6-a+fp16+dotprod+i8mm")
if(ANDROID_ABI STREQUAL "arm64-v8a")
  set(GGML_CPU_ARM_ARCH ${ARCH_BASE} CACHE STRING "" FORCE)
endif()
FetchContent_MakeAvailable(whisper)
add_library(coachwhisper SHARED core.c jni.c)
target_link_libraries(coachwhisper whisper log)
target_compile_options(coachwhisper PRIVATE -O3)

if(ANDROID_ABI STREQUAL "arm64-v8a")
  set(FAST_DIR ${CMAKE_CURRENT_BINARY_DIR}/whisper-rapido)
  set(FAST_LIBS ${FAST_DIR}/src/libwhisper.a ${FAST_DIR}/ggml/src/libggml.a ${FAST_DIR}/ggml/src/libggml-cpu.a ${FAST_DIR}/ggml/src/libggml-base.a)
  ExternalProject_Add(whisper_rapido
    SOURCE_DIR ${whisper_SOURCE_DIR}
    BINARY_DIR ${FAST_DIR}
    CMAKE_ARGS -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE} -DANDROID_ABI=${ANDROID_ABI} -DANDROID_PLATFORM=${ANDROID_PLATFORM}
      -DANDROID_STL=c++_shared -DCMAKE_MAKE_PROGRAM=${CMAKE_MAKE_PROGRAM} -DCMAKE_BUILD_TYPE=Release
      -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=OFF -DWHISPER_BUILD_SERVER=OFF
      -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_LLAMAFILE=OFF -DGGML_CPU_ARM_ARCH=${ARCH_FAST}
    BUILD_COMMAND ${CMAKE_COMMAND} --build ${FAST_DIR} --target whisper --config Release
    INSTALL_COMMAND ""
    BUILD_BYPRODUCTS ${FAST_LIBS})
  add_library(coachwhisper_rapido SHARED core.c jni.c)
  add_dependencies(coachwhisper_rapido whisper_rapido)
  target_include_directories(coachwhisper_rapido PRIVATE ${whisper_SOURCE_DIR}/include ${whisper_SOURCE_DIR}/ggml/include)
  target_link_libraries(coachwhisper_rapido ${FAST_LIBS} log m dl)
  target_compile_options(coachwhisper_rapido PRIVATE -O3)
  set_target_properties(coachwhisper_rapido PROPERTIES LINKER_LANGUAGE CXX)
endif()
