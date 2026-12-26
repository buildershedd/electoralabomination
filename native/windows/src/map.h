// The map: the one thing Windows has no control for, so it's drawn with Direct2D in a window of its own.
#pragma once
#include "engine.h"
#include <functional>

struct MapView {
  HWND window = nullptr;
  std::function<void(const std::string &)> picked; // a place was clicked
  std::function<void()> painted;                   // a brush stroke on the borders editor ended

  bool create(HWND parent, Engine *engine);
  // asks the engine for the shapes and colours as they are now; borders: the borders editor's map
  void load(bool borders);
  void zoom(float factor); // about the middle; a factor of 0 fits the whole map again
};
