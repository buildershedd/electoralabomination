// Text and JSON odds and ends.
#pragma once
#include "engine.h"

inline std::wstring wide(const std::string &s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  std::wstring w(n, 0);
  MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), &w[0], n);
  return w;
}
inline std::string narrow(const std::wstring &w) {
  int n = WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s(n, 0);
  WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), &s[0], n, nullptr, nullptr);
  return s;
}
inline std::string str(const json &o, const char *k) {
  auto i = o.is_object() ? o.find(k) : o.end();
  return i != o.end() && i->is_string() ? i->get<std::string>() : "";
}
inline double num(const json &o, const char *k) {
  auto i = o.is_object() ? o.find(k) : o.end();
  return i != o.end() && i->is_number() ? i->get<double>() : 0;
}
inline bool yes(const json &o, const char *k) {
  auto i = o.is_object() ? o.find(k) : o.end();
  return i != o.end() && i->is_boolean() && i->get<bool>();
}
inline json list(const json &o, const char *k) {
  auto i = o.is_object() ? o.find(k) : o.end();
  return i != o.end() && i->is_array() ? *i : json::array();
}
