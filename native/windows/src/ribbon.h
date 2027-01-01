// Windows 11's ribbon, as Office draws it: a row of tabs over a rounded card of named groups. Windows has no such
// control (its own ribbon framework is the Windows 8 one), so this one is drawn here. Every command in it is still
// one of Windows' buttons or sliders, painted over, so the keyboard and screen readers have them.
#pragma once
#include <functional>
#include <string>
#include <vector>
#include <windows.h>

struct RibItem {
  enum Kind { BIG, SMALL, TOGGLE, DROP, SLIDER, PHOTO } kind = SMALL;
  std::wstring text, name; // shown; said by a screen reader (the text when empty)
  wchar_t glyph = 0;       // from Segoe Fluent Icons
  bool on = false, enabled = true;
  std::function<void()> press;            // BIG, SMALL, TOGGLE, PHOTO
  HBITMAP picture = nullptr;              // PHOTO: a bitmap of picture_w × picture_h pixels, the height of BIG
  int picture_w = 0, picture_h = 0;
  std::vector<std::wstring> items;        // DROP
  int chosen = -1;
  std::function<void(int)> pick;          // DROP, SLIDER
  int steps = 0, at = 0;                  // SLIDER
  std::wstring value;
};
struct RibGroup {
  std::wstring caption;
  std::vector<RibItem> items;
};
struct RibSpec {
  std::wstring file;               // the first tab, which opens a menu
  std::function<void(RECT)> menu;  // given the tab's place on the screen
  std::vector<std::wstring> tabs;
  int tab = 0;
  std::function<void(int)> choose;
  RibItem share, open;             // at the far end of the tab row
  std::vector<RibGroup> groups;
};

struct Ribbon {
  HWND window = nullptr;
  bool create(HWND parent);
  void show(const RibSpec &spec);
  int height() const; // in pixels
  bool collapsed = false;
  std::function<void()> resized; // collapsed or opened

  struct Item;
  RibSpec spec;
  std::vector<Item> *items = nullptr;
  std::string shape; // which controls there are, so they're only remade when that changes
};
