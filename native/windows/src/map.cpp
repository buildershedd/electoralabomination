#include "map.h"
#include "util.h"
#include <d2d1.h>
#include <dwrite.h>
#include <windowsx.h>
#include <algorithm>

namespace {
struct Piece {
  ID2D1Geometry *geometry = nullptr;
  D2D1_COLOR_F color;
  std::string place;
  int id[3] = { -1, -1, -1 };
};
struct Label { std::wstring text; float x, y; };
struct State {
  MapView *view;
  Engine *ea;
  ID2D1Factory *d2d = nullptr;
  IDWriteTextFormat *font = nullptr;
  ID2D1HwndRenderTarget *rt = nullptr;
  ID2D1SolidColorBrush *brush = nullptr;
  ID2D1StrokeStyle *round = nullptr; // joins that don't spike on the map's ragged edges
  std::string key;
  bool borders = false, panning = false;
  std::vector<Piece> pieces;
  ID2D1PathGeometry *lines = nullptr;
  std::vector<Label> labels;
  float x = 0, y = 0, w = 0, h = 0;
  float scale = 1, ox = 0, oy = 0, zoom = 1, panx = 0, pany = 0, fromX = 0, fromY = 0;
  int last[3] = { -2, -2, -2 };
} *map;

template <class T> void release(T *&p) { if (p) p->Release(); p = nullptr; }
D2D1_COLOR_F hex(const std::string &s) {
  return D2D1::ColorF(s.size() == 7 && s[0] == '#' ? (UINT32)strtoul(s.c_str() + 1, nullptr, 16) : 0xDBD9D4);
}

ID2D1PathGeometry *path(const json &rings, bool closed) {
  ID2D1PathGeometry *g = nullptr;
  ID2D1GeometrySink *s = nullptr;
  if (FAILED(map->d2d->CreatePathGeometry(&g)) || FAILED(g->Open(&s))) return g;
  s->SetFillMode(D2D1_FILL_MODE_ALTERNATE);
  for (auto &r : rings) {
    if (r.size() < 4) continue;
    s->BeginFigure(D2D1::Point2F(r[0].get<float>(), r[1].get<float>()), closed ? D2D1_FIGURE_BEGIN_FILLED : D2D1_FIGURE_BEGIN_HOLLOW);
    for (size_t i = 2; i + 1 < r.size(); i += 2) s->AddLine(D2D1::Point2F(r[i].get<float>(), r[i + 1].get<float>()));
    s->EndFigure(closed ? D2D1_FIGURE_END_CLOSED : D2D1_FIGURE_END_OPEN);
  }
  s->Close();
  release(s);
  return g;
}
// g kept to what's inside `mask`; g itself where the system can't (Wine can't)
ID2D1Geometry *within(ID2D1PathGeometry *g, ID2D1PathGeometry *mask) {
  ID2D1PathGeometry *cut = nullptr;
  ID2D1GeometrySink *s = nullptr;
  if (FAILED(map->d2d->CreatePathGeometry(&cut)) || FAILED(cut->Open(&s))) return g;
  HRESULT hr = g->CombineWithGeometry(mask, D2D1_COMBINE_MODE_INTERSECT, nullptr, 0.001f, s);
  s->Close();
  release(s);
  if (FAILED(hr)) {
    release(cut);
    return g;
  }
  release(g);
  return cut;
}
void clear() {
  for (auto &p : map->pieces) release(p.geometry);
  map->pieces.clear();
  release(map->lines);
  map->labels.clear();
  map->w = map->h = 0;
}

void paint() {
  PAINTSTRUCT ps;
  BeginPaint(map->view->window, &ps);
  RECT c;
  GetClientRect(map->view->window, &c);
  if (!map->rt) {
    // one unit a pixel: the window's sizes are in pixels already
    if (SUCCEEDED(map->d2d->CreateHwndRenderTarget(D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1::PixelFormat(), 96, 96),
                                                   D2D1::HwndRenderTargetProperties(map->view->window, D2D1::SizeU(c.right, c.bottom)), &map->rt)))
      map->rt->CreateSolidColorBrush(D2D1::ColorF(0), &map->brush);
  }
  if (map->rt && map->brush) {
    auto brush = [](D2D1_COLOR_F colour) {
      map->brush->SetColor(colour);
      return map->brush;
    };
    float w = (float)c.right, h = (float)c.bottom;
    map->rt->BeginDraw();
    map->rt->SetTransform(D2D1::Matrix3x2F::Identity());
    map->rt->Clear(D2D1::ColorF(GetSysColor(COLOR_WINDOW) == 0 ? 0 : 0xFFFFFF));
    if (!map->pieces.empty() && map->w > 0 && w > 20 && h > 20) {
      map->scale = std::min((w - 8) / map->w, (h - 8) / map->h) * map->zoom;
      map->ox = (w - map->w * map->scale) / 2 - map->x * map->scale + map->panx;
      map->oy = (h - map->h * map->scale) / 2 - map->y * map->scale + map->pany;
      map->rt->SetTransform(D2D1::Matrix3x2F::Scale(map->scale, map->scale) * D2D1::Matrix3x2F::Translation(map->ox, map->oy));
      for (auto &p : map->pieces) {
        map->rt->FillGeometry(p.geometry, brush(p.color));
        map->rt->DrawGeometry(p.geometry, brush(p.color), 0.6f / map->scale, map->round); // closes the seams
      }
      if (map->lines) map->rt->DrawGeometry(map->lines, brush(D2D1::ColorF(0xFFFFFF)), 1.2f / map->scale, map->round);
      map->rt->SetTransform(D2D1::Matrix3x2F::Identity());
      for (auto &l : map->labels) {
        float x = l.x * map->scale + map->ox, y = l.y * map->scale + map->oy;
        D2D1_RECT_F r = D2D1::RectF(x - 40, y - 9, x + 40, y + 9);
        // a white edge round the letters, so they read on any colour
        for (int dx = -1; dx <= 1; dx++)
          for (int dy = -1; dy <= 1; dy++)
            if (dx || dy) map->rt->DrawText(l.text.data(), (UINT32)l.text.size(), map->font, D2D1::RectF(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy), brush(D2D1::ColorF(0xFFFFFF)));
        map->rt->DrawText(l.text.data(), (UINT32)l.text.size(), map->font, r, brush(D2D1::ColorF(0x121212)));
      }
    }
    if (map->rt->EndDraw() == (HRESULT)D2DERR_RECREATE_TARGET) {
      release(map->brush);
      release(map->rt);
    }
  }
  EndPaint(map->view->window, &ps);
}

const Piece *piece_at(float x, float y) {
  if (map->scale <= 0) return nullptr;
  D2D1_POINT_2F at = D2D1::Point2F((x - map->ox) / map->scale, (y - map->oy) / map->scale);
  for (auto p = map->pieces.rbegin(); p != map->pieces.rend(); ++p) {
    BOOL in = FALSE;
    if (SUCCEEDED(p->geometry->FillContainsPoint(at, nullptr, 0.001f, &in)) && in) return &*p;
  }
  return nullptr;
}
// the borders editor's pointer: down, move, up over whatever shape is there
void point(const char *phase, float x, float y) {
  const Piece *p = piece_at(x, y);
  int id[3] = { -1, -1, -1 };
  if (p) memcpy(id, p->id, sizeof id);
  if (!strcmp(phase, "move") && (!p || !memcmp(id, map->last, sizeof id))) return;
  memcpy(map->last, id, sizeof id);
  map->ea->call("pointer", { json({ { "phase", phase }, { "ci", id[0] }, { "k", id[1] }, { "unit", id[2] },
                                    { "x", (x - map->ox) / map->scale }, { "y", (y - map->oy) / map->scale } }).dump() });
}
// keeping the point at (x, y) where it is
void zoom_at(float factor, float x, float y) {
  RECT c;
  GetClientRect(map->view->window, &c);
  float z = factor ? std::max(1.f, std::min(40.f, map->zoom * factor)) : 1, k = z / map->zoom;
  float cx = c.right / 2.f, cy = c.bottom / 2.f;
  map->panx = (x - cx) - (x - cx - map->panx) * k;
  map->pany = (y - cy) - (y - cy - map->pany) * k;
  map->zoom = z;
  if (z == 1) map->panx = map->pany = 0;
  InvalidateRect(map->view->window, nullptr, FALSE);
}

LRESULT CALLBACK proc(HWND window, UINT message, WPARAM w, LPARAM l) {
  float x = (float)GET_X_LPARAM(l), y = (float)GET_Y_LPARAM(l);
  switch (message) {
  case WM_PAINT: paint(); return 0;
  case WM_ERASEBKGND: return 1;
  case WM_SIZE:
    if (map && map->rt) map->rt->Resize(D2D1::SizeU(LOWORD(l), HIWORD(l)));
    InvalidateRect(window, nullptr, FALSE);
    return 0;
  case WM_COMMAND: return SendMessageW(GetParent(window), message, w, l); // the zoom buttons sit on the map
  case WM_LBUTTONDOWN:
    SetFocus(window);
    if (map->borders) {
      SetCapture(window);
      map->last[0] = -2;
      point("down", x, y);
      map->view->load(true);
    } else if (const Piece *p = piece_at(x, y)) {
      if (map->view->picked) map->view->picked(p->place);
    }
    return 0;
  case WM_MOUSEMOVE:
    if (map->panning) {
      map->panx += x - map->fromX, map->pany += y - map->fromY;
      map->fromX = x, map->fromY = y;
      InvalidateRect(window, nullptr, FALSE);
    } else if (map->borders && GetCapture() == window) {
      point("move", x, y);
      map->view->load(true);
    }
    return 0;
  case WM_LBUTTONUP:
    if (map->borders && GetCapture() == window) {
      ReleaseCapture();
      point("up", 0, 0);
      if (map->view->painted) map->view->painted();
    }
    return 0;
  case WM_RBUTTONDOWN:
    if (map->borders) {
      map->panning = true;
      map->fromX = x, map->fromY = y;
      SetCapture(window);
    }
    return 0;
  case WM_RBUTTONUP:
    if (map->panning) {
      map->panning = false;
      ReleaseCapture();
    }
    return 0;
  case WM_MOUSEWHEEL: {
    if (!map->borders) break;
    POINT p = { GET_X_LPARAM(l), GET_Y_LPARAM(l) };
    ScreenToClient(window, &p);
    zoom_at(GET_WHEEL_DELTA_WPARAM(w) > 0 ? 1.25f : 0.8f, (float)p.x, (float)p.y);
    return 0;
  }
  }
  return DefWindowProcW(window, message, w, l);
}
} // namespace

bool MapView::create(HWND parent, Engine *engine) {
  map = new State();
  map->view = this;
  map->ea = engine;
  IDWriteFactory *write = nullptr;
  if (FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, &map->d2d)) ||
      FAILED(DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory), (IUnknown **)&write)))
    return false;
  write->CreateTextFormat(L"Segoe UI", nullptr, DWRITE_FONT_WEIGHT_BOLD, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, 12, L"", &map->font);
  map->font->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
  map->d2d->CreateStrokeStyle(D2D1::StrokeStyleProperties(D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_CAP_STYLE_ROUND, D2D1_LINE_JOIN_ROUND), nullptr, 0, &map->round);
  WNDCLASSW c = {};
  c.lpfnWndProc = proc;
  c.hInstance = GetModuleHandleW(nullptr);
  c.hCursor = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW);
  c.lpszClassName = L"ElectoralMap";
  RegisterClassW(&c);
  window = CreateWindowExW(0, c.lpszClassName, L"", WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, 0, 0, parent, nullptr, c.hInstance, nullptr);
  return window != nullptr;
}

void MapView::zoom(float factor) {
  RECT c;
  GetClientRect(window, &c);
  zoom_at(factor, c.right / 2.f, c.bottom / 2.f);
}

// the shapes are asked for only when they change
void MapView::load(bool borders) {
  std::string have = map->borders == borders ? map->key : "";
  if (map->borders != borders) map->zoom = 1, map->panx = map->pany = 0;
  json now = map->ea->get(borders ? "bordersMap" : "mapShapes", { have });
  if (!now.is_object()) return;
  if (now.contains("polys")) {
    clear();
    map->key = str(now, "key");
    map->borders = borders;
    json polys = list(now, "polys"), ids = list(now, "ids"), places = list(now, "places"), outlines = list(now, "within"), inside = list(now, "inside");
    std::vector<ID2D1PathGeometry *> masks;
    for (auto &o : outlines) masks.push_back(path(o, true));
    D2D1_RECT_F all = D2D1::RectF(1e30f, 1e30f, -1e30f, -1e30f);
    for (size_t i = 0; i < polys.size(); i++) {
      Piece p;
      if (i < places.size()) p.place = places[i].get<std::string>();
      for (int k = 0; k < 3 && i < ids.size(); k++) p.id[k] = ids[i][k].get<int>();
      ID2D1PathGeometry *g = path(polys[i], true);
      int m = i < inside.size() ? inside[i].get<int>() : -1;
      p.geometry = m >= 0 && m < (int)masks.size() ? within(g, masks[m]) : g;
      D2D1_RECT_F b;
      if (SUCCEEDED(p.geometry->GetBounds(nullptr, &b)) && b.right >= b.left) {
        all.left = std::min(all.left, b.left), all.top = std::min(all.top, b.top);
        all.right = std::max(all.right, b.right), all.bottom = std::max(all.bottom, b.bottom);
      }
      map->pieces.push_back(p);
    }
    for (auto *m : masks) release(m);
    if (all.right > all.left) map->x = all.left, map->y = all.top, map->w = all.right - all.left, map->h = all.bottom - all.top;
    if (!borders) map->lines = path(list(now, "lines"), false);
  }
  json colors = list(now, "colors");
  for (size_t i = 0; i < map->pieces.size() && i < colors.size(); i++) map->pieces[i].color = hex(colors[i].is_string() ? colors[i].get<std::string>() : "");
  if (borders) {
    release(map->lines);
    map->lines = path(list(now, "lines"), false);
    map->labels.clear();
    for (auto &l : list(now, "labels")) map->labels.push_back({ wide(str(l, "text")), (float)num(l, "x"), (float)num(l, "y") });
  }
  InvalidateRect(window, nullptr, FALSE);
}
