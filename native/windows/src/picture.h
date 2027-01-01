// Faces and party symbols (core.ts, picture): a face in a circle, or a party's one-colour symbol in white on
// its colour. Drawn once per size and kept.
#pragma once
#include "util.h"

// `pic` is a core.ts Pic; `folder` holds data\. Null if there is none.
HBITMAP picture(const json &pic, int size, const std::wstring &folder, COLORREF behind);

// Weekly Elections' card: EA.startPicture's map (asked for at w × h, each state in its own colour) with who is
// standing (`faces`, Pics) in circles along its foot. Null if there is no map.
HBITMAP card_picture(const json &map, const json &faces, int w, int h, const std::wstring &folder);

// a picture file cut square from the middle, 256 across, on white, as a JPEG data: address ("" if it can't be read)
std::string square_jpeg(const std::wstring &path);
