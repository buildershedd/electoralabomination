// The intro film (public/intro, src/state/intro.ts) over the window: decoded by Media Foundation, its words painted
// on each picture in the app's language, its sound played by waveOut. Media Foundation is loaded only here, so a
// Windows without it (an "N" edition with no media pack) just has no film.
#pragma once
#include <windows.h>
#include <functional>
#include <string>
#include "nlohmann/json.hpp"

namespace intro {
// folder: where intro\ is (trailer.mp4, rename.mp4, Oswald-Bold.ttf). info: EA.intro(). updated: the rename plays
// first. held: show a still and wait for Play (no motion was asked for). done: called once, after it has closed,
// with whether it was really shown. False if it can't play here.
bool start(HWND window, const std::wstring &folder, const nlohmann::json &info, bool updated, bool held, HFONT font, std::function<void(bool)> done);
HWND view();    // the film's window while it's up, else null
void fit();     // over the whole of its parent again, on top
void skip();    // closes it (as shown)
void abandon(); // closes it, not shown (the app is quitting)
}
