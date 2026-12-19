cmake_minimum_required(VERSION 3.14)
project(quant_engine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
    set(CMAKE_BUILD_TYPE Release CACHE STRING "Build type" FORCE)
endif()

add_executable(quant_engine main.cpp)

if(MSVC)
    target_compile_options(quant_engine PRIVATE /W4)
else()
    target_compile_options(quant_engine PRIVATE -Wall -Wextra -Wpedantic)
endif()
