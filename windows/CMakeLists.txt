# Wake-Up Schedule for Windows. See windows/README.md.
#
# Build (Windows, with Qt 6.8 or later and Visual Studio's compiler):
#   cmake -S windows -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt folder>
#   cmake --build build
#   cmake --install build --prefix dist      (the program and every file it loads, ready for windeployqt)
# It also builds on Linux, for testing: run it with WAKEUP_ROOT set to the repo folder.
cmake_minimum_required(VERSION 3.21)

# The version comes from the Plasma widget's metadata.json, the one place it's written.
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/../package/metadata.json" WAKEUP_METADATA)
string(JSON WAKEUP_VERSION GET "${WAKEUP_METADATA}" KPlugin Version)
project(WakeUpSchedule VERSION ${WAKEUP_VERSION} LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 6.8 REQUIRED COMPONENTS Core Gui Widgets Network Qml Quick)

set(SOURCES src/main.cpp src/Settings.cpp src/Host.cpp src/Settings.h src/Host.h src/FormData.h)
if(WIN32)
    list(APPEND SOURCES src/taskbar_win.cpp app.rc)
else()
    list(APPEND SOURCES src/taskbar_other.cpp)
endif()

add_executable(WakeUpSchedule WIN32 ${SOURCES})
target_link_libraries(WakeUpSchedule PRIVATE Qt6::Core Qt6::Gui Qt6::Widgets Qt6::Network Qt6::Qml Qt6::Quick)
if(WIN32)
    target_link_libraries(WakeUpSchedule PRIVATE shell32 user32)
    target_compile_definitions(WakeUpSchedule PRIVATE UNICODE _UNICODE WINVER=0x0A00 _WIN32_WINNT=0x0A00)
endif()
target_compile_definitions(WakeUpSchedule PRIVATE WAKEUP_VERSION="${WAKEUP_VERSION}")

# The installed folder mirrors the repo: package/ and windows/ beside the program.
install(TARGETS WakeUpSchedule RUNTIME DESTINATION .)
install(DIRECTORY ../package/ DESTINATION package
        PATTERN "scripts" EXCLUDE)
# licenses/: Qt's licence texts and a notice, which go with every installer and zip (Qt is LGPL-3.0).
install(DIRECTORY qml stand-ins config icons licenses DESTINATION windows)
