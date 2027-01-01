// A column (or strip) of Windows' own controls, scrolled when it doesn't fit. It's given what should be there now,
// and changes only the controls that differ, so focus and what's being typed stay put.
#pragma once
#include "engine.h"
#include <functional>
#include <memory>

struct Spec {
  enum Kind { TEXT, BUTTON, CHECK, COMBO, SLIDER, FIELD, SWATCH, PICTURE, GROUP } kind = TEXT;
  int x = 0, y = 0, w = 0, h = 0; // in pixels, before scrolling
  std::wstring text;
  int font = 0;               // FONT_…
  bool dim = false, right = false, left = false, enabled = true;
  bool on = false;            // CHECK
  std::vector<std::wstring> items;
  int chosen = -1;            // COMBO
  int steps = 0, at = 0;      // SLIDER
  COLORREF colour = 0;        // SWATCH
  HBITMAP picture = nullptr;  // PICTURE (picture.h keeps it); `text` is what a screen reader says; `press`, if set, a click
  std::function<void()> press;                      // BUTTON
  std::function<void(bool)> toggle;                 // CHECK
  std::function<void(int)> pick;                    // COMBO, SLIDER
  std::function<void(const std::wstring &)> enter;  // FIELD
};

enum { FONT_PLAIN, FONT_BOLD, FONT_HEAD, FONT_BIG, FONT_HUGE, FONTS };
void make_fonts(int dpi);
HFONT font_of(int font);
// pixels for 96-dpi units
int px(int units);
// how tall `text` is, wrapped to `width`
int text_height(const std::wstring &text, int width, int font);
int text_width(const std::wstring &text, int font);

struct Panel {
  HWND window = nullptr;
  struct Control;
  std::vector<std::unique_ptr<Control>> controls;
  int scroll = 0, height = 0;

  Panel();
  ~Panel(); // (where Control is known)

  bool create(HWND parent);
  void place(int x, int y, int w, int h);
  void show(const std::vector<Spec> &specs);
  void top(); // scroll back to the top
  int width() const; // what the controls have, past the scroll bar
};
