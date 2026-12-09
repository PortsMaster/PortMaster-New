cmake_minimum_required(VERSION 3.16)
project(minife_portmaster LANGUAGES CXX)

find_package(PkgConfig REQUIRED)
pkg_check_modules(SDL12 REQUIRED IMPORTED_TARGET sdl)
if(NOT SDL12_VERSION VERSION_LESS 2)
  message(FATAL_ERROR "MiniFE must compile against the real SDL 1.2 SDK")
endif()

file(GLOB GUICHAN_CORE CONFIGURE_DEPENDS
  "${GUICHAN_SOURCE}/src/*.cpp"
  "${GUICHAN_SOURCE}/src/widgets/*.cpp")
add_library(minife_guichan STATIC ${GUICHAN_CORE}
  "${GUICHAN_SOURCE}/src/sdl/sdlgraphics.cpp"
  "${GUICHAN_SOURCE}/src/sdl/sdlimage.cpp"
  "${GUICHAN_SOURCE}/src/sdl/sdlinput.cpp")
target_include_directories(minife_guichan PUBLIC "${GUICHAN_SOURCE}/include")
target_link_libraries(minife_guichan PUBLIC PkgConfig::SDL12)
target_compile_features(minife_guichan PUBLIC cxx_std_11)

add_executable(minife "${MINIFE_SOURCE}/src/main.cpp")
target_link_libraries(minife PRIVATE minife_guichan)
target_compile_options(minife PRIVATE -Wall -Wextra)
target_link_options(minife PRIVATE -Wl,--as-needed)
