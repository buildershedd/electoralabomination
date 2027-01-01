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
    // decoded now, while the stream is there (with nowhere to put the pixel, the call fails and the picture was dropped)
    Color first;
    if (b) b->GetPixel(0, 0, &first);
    stream->Release();
  } else if (!src.empty() && src.find("..") == std::string::npos) {
    b.reset(new Bitmap((folder + L"\\data\\" + wide(src)).c_str()));
  }
  if (b && b->GetLastStatus() != Ok) b.reset();
  return b;
}

static void start_gdiplus() {
  static ULONG_PTR started = 0;
  if (!started) {
    GdiplusStartupInput in;
    GdiplusStartup(&started, &in, nullptr);
  }
}
static unsigned rgb_of(const std::string &hex) { return hex.size() == 7 ? (unsigned)strtoul(hex.c_str() + 1, nullptr, 16) : 0x888888; }
static Color colour_of(const std::string &hex) {
  const unsigned rgb = rgb_of(hex);
  return Color(255, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255);
}

// the face or symbol on its colour, filling a size × size square (a circle is cut from it after)
static void draw_square(Graphics &g, const json &pic, int size, const std::wstring &folder) {
  const std::string src = str(pic, "src"), text = str(pic, "text");
  g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
  g.SetPixelOffsetMode(PixelOffsetModeHighQuality);
  g.Clear(colour_of(str(pic, "color")));
  std::unique_ptr<Bitmap> image = load(src, folder);
  REAL w = image ? (REAL)image->GetWidth() : 0, h = image ? (REAL)image->GetHeight() : 0;
  if (w > 0 && h > 0 && yes(pic, "face")) {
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

// a ring of [x0, y0, x1, y1, …]
static void add_ring(GraphicsPath &path, const json &ring) {
  if (!ring.is_array() || ring.size() < 6) return;
  std::vector<PointF> points;
  for (size_t i = 0; i + 1 < ring.size(); i += 2) points.emplace_back(ring[i].get<REAL>(), ring[i + 1].get<REAL>());
  path.AddPolygon(points.data(), (INT)points.size());
}

HBITMAP card_picture(const json &map, const json &faces, int w, int h, const std::wstring &folder) {
  if (!map.is_object() || w <= 0 || h <= 0) return nullptr;
  static std::map<std::string, HBITMAP> kept;
  const std::string key = std::to_string(w) + "x" + std::to_string(h) + "|" + faces.dump();
  auto had = kept.find(key);
  if (had != kept.end()) return had->second;
  start_gdiplus();
  Bitmap card(w, h, PixelFormat32bppPARGB);
  {
    Graphics g(&card);
    g.Clear(Color(255, 233, 240, 247));
    g.SetSmoothingMode(SmoothingModeAntiAlias);
    const json rest = map.contains("rest") ? map["rest"] : json::array(), places = map.contains("places") ? map["places"] : json::array();
    const json colors = map.contains("colors") ? map["colors"] : json::array();
    SolidBrush land(Color(255, 225, 229, 234));
    for (auto &ring : rest) {
      GraphicsPath path;
      add_ring(path, ring);
      g.FillPath(&land, &path);
    }
    for (size_t i = 0; i < places.size(); i++) {
      GraphicsPath path;
      add_ring(path, places[i]);
      SolidBrush own(colour_of(i < colors.size() && colors[i].is_string() ? colors[i].get<std::string>() : ""));
      g.FillPath(&own, &path);
    }
    // white, then the party's colour, round each face: it stands on a map
    const int n = faces.is_array() ? (int)faces.size() : 0;
    if (n) {
      const int gap = std::max(2, w / 64), size = std::min(h * 3 / 10, (w - gap * (n + 1)) / n);
      int x = (w - (size + gap) * n + gap) / 2, y = h - size - gap;
      for (auto &pic : faces) {
        const REAL ring = std::max(1.0f, size * 0.06f);
        SolidBrush white(Color(255, 255, 255, 255)), party(colour_of(str(pic, "color")));
        g.FillEllipse(&white, (REAL)x, (REAL)y, (REAL)size, (REAL)size);
        g.FillEllipse(&party, x + ring * 0.6f, y + ring * 0.6f, size - ring * 1.2f, size - ring * 1.2f);
        const int inner = std::max(1, (int)(size - ring * 3.2f));
        // cut to a circle on its own, as picture() does, then laid over the ring
        Bitmap square(inner, inner, PixelFormat32bppPARGB), cut(inner, inner, PixelFormat32bppPARGB);
        {
          Graphics s(&square);
          draw_square(s, pic, inner, folder);
        }
        {
          Graphics c(&cut);
          c.Clear(Color(0, 0, 0, 0));
          c.SetSmoothingMode(SmoothingModeAntiAlias);
          c.SetPixelOffsetMode(PixelOffsetModeHighQuality);
          TextureBrush brush(&square);
          c.FillEllipse(&brush, 0, 0, inner, inner);
        }
        g.DrawImage(&cut, x + (size - inner) / 2, y + (size - inner) / 2, inner, inner);
        x += size + gap;
      }
    }
  }
  HBITMAP out = nullptr;
  card.GetHBITMAP(Color(255, 233, 240, 247), &out);
  return kept[key] = out;
}

HBITMAP picture(const json &pic, int size, const std::wstring &folder, COLORREF behind) {
  if (!pic.is_object() || size <= 0) return nullptr;
  static std::map<std::string, HBITMAP> kept;
  start_gdiplus();
  const std::string src = str(pic, "src"), hex = str(pic, "color"), text = str(pic, "text");
  const std::string key = src + "|" + hex + "|" + text + "|" + std::to_string(size) + "|" + std::to_string(behind);
  auto had = kept.find(key);
  if (had != kept.end()) return had->second;

  Bitmap square(size, size, PixelFormat32bppPARGB);
  {
    Graphics g(&square);
    draw_square(g, pic, size, folder);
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

std::string square_jpeg(const std::wstring &path) {
  static ULONG_PTR started = 0;
  if (!started) {
    GdiplusStartupInput in;
    GdiplusStartup(&started, &in, nullptr);
  }
  Bitmap whole(path.c_str());
  if (whole.GetLastStatus() != Ok) return "";
  const int w = (int)whole.GetWidth(), h = (int)whole.GetHeight(), side = std::min(w, h);
  Bitmap square(256, 256, PixelFormat24bppRGB);
  {
    Graphics g(&square);
    g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
    g.Clear(Color(255, 255, 255, 255));
    g.DrawImage(&whole, Rect(0, 0, 256, 256), (w - side) / 2, (h - side) / 2, side, side, UnitPixel);
  }
  // the JPEG encoder's fixed id
  const CLSID jpeg = { 0x557cf401, 0x1a04, 0x11d3, { 0x9a, 0x73, 0x00, 0x00, 0xf8, 0x1e, 0xf3, 0x2e } };
  IStream *stream = nullptr;
  if (CreateStreamOnHGlobal(nullptr, TRUE, &stream) != S_OK) return "";
  std::string out;
  if (square.Save(stream, &jpeg, nullptr) == Ok) {
    HGLOBAL memory = nullptr;
    STATSTG stat = {};
    GetHGlobalFromStream(stream, &memory);
    stream->Stat(&stat, STATFLAG_NONAME);
    const BYTE *bytes = (const BYTE *)GlobalLock(memory);
    static const char *abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    out = "data:image/jpeg;base64,";
    const size_t n = (size_t)stat.cbSize.QuadPart;
    for (size_t i = 0; i < n; i += 3) {
      const unsigned v = bytes[i] << 16 | (i + 1 < n ? bytes[i + 1] << 8 : 0) | (i + 2 < n ? bytes[i + 2] : 0);
      out += abc[v >> 18 & 63];
      out += abc[v >> 12 & 63];
      out += i + 1 < n ? abc[v >> 6 & 63] : '=';
      out += i + 2 < n ? abc[v & 63] : '=';
    }
    GlobalUnlock(memory);
  }
  stream->Release();
  return out;
}
