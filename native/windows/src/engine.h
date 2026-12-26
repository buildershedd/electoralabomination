// The engine, in a Node child process (host.js). Every call waits for its answer.
#pragma once
#include <windows.h>
#include <string>
#include <vector>
#include "nlohmann/json.hpp"

using json = nlohmann::json;

struct Engine {
  HANDLE process = nullptr, in = nullptr, out = nullptr;
  std::string buffered, error;

  bool start(const std::wstring &folder, const std::string &lang);
  void stop();
  // EA.<name>(args…) as the text it returned ("" for nothing or a failure)
  std::string call(const std::string &name, const json &args = json::array());
  // the same, read as JSON; null if it wasn't
  json get(const std::string &name, const json &args = json::array());
};
