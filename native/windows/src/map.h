// The map: the one thing Windows has no control for, so it's drawn with Direct2D in a window of its own.
#pragma once
#include "engine.h"
#include <functional>

struct MapView {
  HWND window = nullptr;
  std::function<void(const std::string &)> picked; // a place was clicked
  std::function<void()> painted;                   // a brush stroke on the borders editor ended
  std::function<void(const std::string &, bool)> add; // land clicked while adding it; true: its whole country
  std::function<void()> stopped;                      // Esc while picking with the keys
  // the map tools
  bool globe = false, otherLand = true, seeThrough = false, adding = false, selecting = false;
  bool cities = false, towns = false, roads = false;

  bool create(HWND parent, Engine *engine);
  // asks the engine for the shapes and colours as they are now; borders: the borders editor's map
  void load(bool borders);
  void zoom(float factor); // about the middle; a factor of 0 fits the whole map again
  void renew();            // a fresh drawing surface, for when something has been over the whole window
};
