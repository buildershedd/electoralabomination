// Faces and party symbols (core.ts, picture): a face in a circle, or a party's one-colour symbol in white on
// its colour. Drawn once per size and kept.
#pragma once
#include "util.h"

// `pic` is a core.ts Pic; `folder` holds data\. Null if there is none.
HBITMAP picture(const json &pic, int size, const std::wstring &folder, COLORREF behind);

// a picture file cut square from the middle, 256 across, on white, as a JPEG data: address ("" if it can't be read)
std::string square_jpeg(const std::wstring &path);
