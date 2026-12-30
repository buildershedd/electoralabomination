#include "picture.h"
#include <objidl.h>
#include <algorithm>
#include <map>
#include <memory>
using std::max;
using std::min;
#include <gdiplus.h>

using namespace Gdiplus;

static std::vector<BYTE> from_base64(const std::string &text) {
  std::vector<BYTE> out;
  unsigned bits = 0;
  int have = 0;
  for (char c : text) {
    int v = c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52 : c == '+' ? 62 : c == '/' ? 63 : -1;
    if (v < 0) continue;
    bits = (bits << 6 | v) & 0xffffff, have += 6;
    if (have >= 8) out.push_back((BYTE)(bits >> (have -= 8)));
  }
  return out;
}

static std::unique_ptr<Bitmap> load(const std::string &src, const std::wstring &folder) {
  std::unique_ptr<Bitmap> b;
  if (src.compare(0, 5, "data:") == 0) {
    size_t comma = src.find(',');
    if (comma == std::string::npos) return nullptr;
    std::vector<BYTE> bytes = from_base64(src.substr(comma + 1));
    HGLOBAL memory = GlobalAlloc(GMEM_MOVEABLE, bytes.size() ? bytes.size() : 1);
    if (!memory) return nullptr;
    memcpy(GlobalLock(memory), bytes.data(), bytes.size());
    GlobalUnlock(memory);
    IStream *stream = nullptr;
    if (CreateStreamOnHGlobal(memory, TRUE, &stream) != S_OK) return nullptr;
    // copied out of the stream, so that it can go
    Bitmap from(stream);
    if (from.GetLastStatus() == Ok) b.reset(from.Clone(0, 0, from.GetWidth(), from.GetHeight(), PixelFormat32bppPARGB));
    if (b) b->GetPixel(0, 0, nullptr);
    stream->Release();
  } else if (!src.empty() && src.find("..") == std::string::npos) {
    b.reset(new Bitmap((folder + L"\\data\\" + wide(src)).c_str()));
  }
  if (b && b->GetLastStatus() != Ok) b.reset();
  return b;
}

HBITMAP picture(const json &pic, int size, const std::wstring &folder, COLORREF behind) {
  if (!pic.is_object() || size <= 0) return nullptr;
  static ULONG_PTR started = 0;
  static std::map<std::string, HBITMAP> kept;
  if (!started) {
    GdiplusStartupInput in;
    GdiplusStartup(&started, &in, nullptr);
  }
  const std::string src = str(pic, "src"), hex = str(pic, "color"), text = str(pic, "text");
  const bool face = yes(pic, "face");
  const std::string key = src + "|" + hex + "|" + text + "|" + std::to_string(size) + "|" + std::to_string(behind);
  auto had = kept.find(key);
  if (had != kept.end()) return had->second;

  unsigned rgb = hex.size() == 7 ? (unsigned)strtoul(hex.c_str() + 1, nullptr, 16) : 0x888888;
  Bitmap square(size, size, PixelFormat32bppPARGB);
  {
    Graphics g(&square);
    g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
    g.SetPixelOffsetMode(PixelOffsetModeHighQuality);
    g.Clear(Color(255, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255));
    std::unique_ptr<Bitmap> image = load(src, folder);
    REAL w = image ? (REAL)image->GetWidth() : 0, h = image ? (REAL)image->GetHeight() : 0;
    if (w > 0 && h > 0 && face) {
      REAL k = std::max(size / w, size / h);
      // a little high: the face is
      g.DrawImage(image.get(), RectF((size - w * k) / 2, (size - h * k) / 4, w * k, h * k));
    } else if (w > 0 && h > 0) {
      REAL k = std::min(size * 0.72f / w, size * 0.72f / h);
      ColorMatrix white = { { { 0, 0, 0, 0, 0 }, { 0, 0, 0, 0, 0 }, { 0, 0, 0, 0, 0 }, { 0, 0, 0, 1, 0 }, { 1, 1, 1, 0, 1 } } };
      ImageAttributes tint;
      tint.SetColorMatrix(&white);
      g.DrawImage(image.get(), RectF((size - w * k) / 2, (size - h * k) / 2, w * k, h * k), 0, 0, w, h, UnitPixel, &tint);
    } else {
      std::wstring words = wide(text);
      Font font(L"Segoe UI", std::max(8.0f, size * 0.3f), FontStyleBold, UnitPixel);
      StringFormat middle;
      middle.SetAlignment(StringAlignmentCenter);
      middle.SetLineAlignment(StringAlignmentCenter);
      SolidBrush ink(Color(255, 255, 255, 255));
      g.SetTextRenderingHint(TextRenderingHintAntiAlias);
      g.DrawString(words.c_str(), -1, &font, RectF(0, 0, (REAL)size, (REAL)size), &middle, &ink);
    }
  }
  const Color back(255, GetRValue(behind), GetGValue(behind), GetBValue(behind));
  Bitmap round(size, size, PixelFormat32bppPARGB);
  {
    Graphics g(&round);
    g.Clear(back);
    g.SetSmoothingMode(SmoothingModeAntiAlias);
    g.SetPixelOffsetMode(PixelOffsetModeHighQuality);
    TextureBrush brush(&square);
    g.FillEllipse(&brush, 0, 0, size, size);
  }
  HBITMAP out = nullptr;
  round.GetHBITMAP(back, &out);
  return kept[key] = out;
}
