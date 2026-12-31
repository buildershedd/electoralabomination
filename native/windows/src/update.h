// Updating from GitHub releases. The engine decides whether a release is newer (EA.update,
// src/state/update.ts); update.js fetches and unpacks; this asks, and swaps the files once we've quit.
#pragma once
#include <windows.h>
#include <string>
#include "engine.h"

namespace update {
// ask GitHub on a thread; `message` is posted to the window, with the answer, when there is one to give
void look(HWND window, UINT message, const std::wstring &folder);
// that message's lParam: shows the offer, if the release makes one, and carries it out
void offer(HWND window, Engine &ea, const std::wstring &folder, LPARAM answer);
}
