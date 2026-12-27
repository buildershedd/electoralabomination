#include "map.h"
#include "util.h"
#include "../../common/geo.h"
#include <d2d1.h>
#include <dwrite.h>
#include <windowsx.h>
#include <algorithm>
#include <map>

namespace {
struct Piece {
  ID2D1Geometry *geometry = nullptr;
  D2D1_COLOR_F color;
  std::string place;
  int id[3] = { -1, -1, -1 };
};
struct Label { std::wstring text; float x, y; };
// the results map: rings of longitude and latitude, projected as they're drawn (native/common/geo.h)
struct Shape {
  std::vector<std::vector<double>> rings;
  std::string place;
  int kind = 0, inside = -1; // 0 land off the map, 1 a place, 2 a constituency kept within its place
  D2D1_COLOR_F color;
};
struct City { double lon, lat; std::wstring name; double from; bool city, capital; };
struct Road { int kind; double from; std::vector<double> line; };
struct World {
  std::string key, frame;
  std::vector<Shape> shapes;
  std::vector<std::vector<std::vector<double>>> within;
  std::vector<std::vector<double>> lines;
  double box[4] = { -170, -56, 190, 78 };
  std::vector<City> cities;
  std::vector<Road> roads;
  GeoView view = {};
  bool fitted = false, moved = false, dragging = false, asked = false;
  // where the keyboard can go: a point to each place
  std::vector<std::string> ids;
  std::vector<double> at;
  int cursor = -1;
  float downX = 0, downY = 0;
  int w = 0, h = 0;
};
struct State {
  World world;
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

std::vector<std::vector<double>> read_rings(const json &j) {
  std::vector<std::vector<double>> out;
  for (auto &r : j) out.push_back(r.get<std::vector<double>>());
  return out;
}
// the rings as they lie on screen; null when none of them shows
ID2D1PathGeometry *projected(const std::vector<std::vector<double>> &rings, bool closed, bool back = false) {
  World &w = map->world;
  ID2D1PathGeometry *g = nullptr;
  ID2D1GeometrySink *s = nullptr;
  std::vector<double> out;
  for (auto &r : rings) {
    int n = (int)r.size() / 2;
    out.resize(r.size());
    int got = geo_thin(out.data(), geo_ring(&w.view, r.data(), n, out.data(), back), 0.8);
    if (got < 2) continue;
    if (!g) {
      if (FAILED(map->d2d->CreatePathGeometry(&g)) || FAILED(g->Open(&s))) { release(g); return nullptr; }
      s->SetFillMode(D2D1_FILL_MODE_ALTERNATE);
    }
    s->BeginFigure(D2D1::Point2F((float)out[0], (float)out[1]), closed ? D2D1_FIGURE_BEGIN_FILLED : D2D1_FIGURE_BEGIN_HOLLOW);
    for (int i = 1; i < got; i++) s->AddLine(D2D1::Point2F((float)out[2 * i], (float)out[2 * i + 1]));
    s->EndFigure(closed ? D2D1_FIGURE_END_CLOSED : D2D1_FIGURE_END_OPEN);
  }
  if (s) {
    s->Close();
    release(s);
  }
  return g;
}
void text(const std::wstring &t, float x, float y, float wide_, DWRITE_TEXT_ALIGNMENT align, D2D1_COLOR_F ink, D2D1_COLOR_F edge) {
  D2D1_RECT_F r = D2D1::RectF(x, y - 9, x + wide_, y + 9);
  map->font->SetTextAlignment(align);
  map->brush->SetColor(edge);
  for (int dx = -1; dx <= 1; dx++)
    for (int dy = -1; dy <= 1; dy++)
      if (dx || dy) map->rt->DrawText(t.data(), (UINT32)t.size(), map->font, D2D1::RectF(r.left + dx, r.top + dy, r.right + dx, r.bottom + dy), map->brush);
  map->brush->SetColor(ink);
  map->rt->DrawText(t.data(), (UINT32)t.size(), map->font, r, map->brush);
  map->font->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
}
void draw_world(float width, float height) {
  World &w = map->world;
  MapView &v = *map->view;
  auto brush = [](D2D1_COLOR_F colour) {
    map->brush->SetColor(colour);
    return map->brush;
  };
  if (w.view.globe != (v.globe ? 1 : 0)) w.fitted = false;
  w.view.globe = v.globe ? 1 : 0;
  if (!w.fitted || (!w.moved && (w.w != (int)width || w.h != (int)height))) {
    geo_fit(&w.view, w.box, width, height);
    w.fitted = true, w.moved = false;
  }
  w.view.x = width / 2, w.view.y = height / 2;
  w.w = (int)width, w.h = (int)height;
  D2D1_COLOR_F white = D2D1::ColorF(0xFFFFFF), land = D2D1::ColorF(0xE4E2DD);
  bool clear = v.globe && v.seeThrough, others = v.otherLand || v.adding;
  if (v.globe) {
    D2D1_ELLIPSE ball = D2D1::Ellipse(D2D1::Point2F(width / 2, height / 2), (float)w.view.scale, (float)w.view.scale);
    if (!clear) map->rt->FillEllipse(ball, brush(D2D1::ColorF(0xDCE7F2)));
    else
      for (auto &s : w.shapes) { // the far side, faint, through the ball
        if (s.kind == 2 || (!s.kind && !others)) continue;
        if (ID2D1PathGeometry *g = projected(s.rings, true, true)) {
          D2D1_COLOR_F c = s.kind ? s.color : D2D1::ColorF(0x8A867D);
          c.a = 0.25f;
          map->rt->FillGeometry(g, brush(c));
          release(g);
        }
      }
    map->rt->DrawEllipse(ball, brush(D2D1::ColorF(0xAAB9C8)), 1);
  }
  int clip = -1;
  ID2D1PathGeometry *mask = nullptr;
  ID2D1Layer *layer = nullptr;
  auto unclip = [&] {
    if (layer) map->rt->PopLayer();
    release(layer);
    release(mask);
    clip = -1;
  };
  for (auto &s : w.shapes) {
    if (!s.kind && !others) continue;
    if (s.inside != clip) {
      unclip();
      clip = s.inside;
      if (clip >= 0 && clip < (int)w.within.size() && (mask = projected(w.within[clip], true)) && SUCCEEDED(map->rt->CreateLayer(nullptr, &layer)))
        map->rt->PushLayer(D2D1::LayerParameters(D2D1::InfiniteRect(), mask), layer);
    }
    ID2D1PathGeometry *g = projected(s.rings, true);
    if (!g) continue;
    map->rt->FillGeometry(g, brush(s.kind ? s.color : land));
    if (s.kind != 2) map->rt->DrawGeometry(g, brush(white), s.kind ? 1.f : 0.7f, map->round);
    release(g);
  }
  unclip();
  if (ID2D1PathGeometry *g = w.lines.empty() ? nullptr : projected(w.lines, false)) {
    map->rt->DrawGeometry(g, brush(white), 0.8f, map->round);
    release(g);
  }
  double level = geo_level(&w.view);
  if (v.roads) {
    const double from[3] = { 3, 4.4, 6 };
    const float thick[3] = { 1.3f, 1.0f, 0.7f };
    std::vector<std::vector<double>> by[3];
    for (auto &r : w.roads) {
      if (r.from > level + 0.5 || level < from[r.kind] || r.line.size() < 4) continue;
      double x, y;
      if (!geo_project(&w.view, r.line[0], r.line[1], &x, &y) || x < -width || x > 2 * width || y < -height || y > 2 * height) continue;
      by[r.kind].push_back(r.line);
    }
    for (int k = 2; k >= 0; k--)
      if (ID2D1PathGeometry *g = by[k].empty() ? nullptr : projected(by[k], false)) {
        map->rt->DrawGeometry(g, brush(D2D1::ColorF(0x45413A, 0.75f)), thick[k], map->round);
        release(g);
      }
  }
  if (v.cities || v.towns) {
    std::vector<D2D1_POINT_2F> taken;
    for (auto &c : w.cities) {
      if (c.from > level + (c.city ? 1 : 0.5) || !(c.city ? v.cities : v.towns)) continue;
      double x, y;
      if (!geo_project(&w.view, c.lon, c.lat, &x, &y) || x < 0 || x > width || y < 0 || y > height) continue;
      bool close = false;
      for (auto &t : taken)
        if (fabs(t.x - x) < 56 && fabs(t.y - y) < 16) close = true;
      if (close) continue;
      taken.push_back(D2D1::Point2F((float)x, (float)y));
      D2D1_ELLIPSE dot = D2D1::Ellipse(taken.back(), c.capital ? 3.5f : 2.5f, c.capital ? 3.5f : 2.5f);
      map->rt->FillEllipse(dot, brush(D2D1::ColorF(0x121212)));
      map->rt->DrawEllipse(dot, brush(white), 1);
      text(c.name, (float)x + 5, (float)y, 160, DWRITE_TEXT_ALIGNMENT_LEADING, D2D1::ColorF(0x121212), white);
      if (taken.size() >= 250) break;
    }
  }
  if (v.selecting && w.cursor >= 0 && w.cursor < (int)w.ids.size()) {
    for (auto &s : w.shapes)
      if (s.kind && s.place == w.ids[w.cursor])
        if (ID2D1PathGeometry *g = projected(s.rings, true)) {
          map->rt->DrawGeometry(g, brush(D2D1::ColorF(0x121212)), 2.5f, map->round);
          release(g);
        }
    double x, y;
    if (geo_project(&w.view, w.at[2 * w.cursor], w.at[2 * w.cursor + 1], &x, &y))
      text(wide(str(map->ea->get("place", { w.ids[w.cursor] }), "name")), (float)x - 100, (float)y, 200, DWRITE_TEXT_ALIGNMENT_CENTER, D2D1::ColorF(0x121212), white);
  }
}
const Shape *shape_at(float x, float y) {
  World &w = map->world;
  double lon, lat;
  if (!geo_unproject(&w.view, x, y, &lon, &lat)) return nullptr;
  for (auto s = w.shapes.rbegin(); s != w.shapes.rend(); ++s) {
    if (!s->kind && !(map->view->otherLand || map->view->adding)) continue;
    bool in = false;
    for (auto &r : s->rings) in ^= geo_in_ring(r.data(), (int)r.size() / 2, lon, lat) != 0;
    if (in) return &*s;
  }
  return nullptr;
}
// an arrow: the next place that way
void step(double dx, double dy) {
  World &w = map->world;
  std::vector<double> xy(w.at.size());
  for (size_t i = 0; i < w.ids.size(); i++)
    if (!geo_project(&w.view, w.at[2 * i], w.at[2 * i + 1], &xy[2 * i], &xy[2 * i + 1])) xy[2 * i] = xy[2 * i + 1] = 1e9;
  w.cursor = geo_step(xy.data(), (int)w.ids.size(), w.cursor, dx, dy, w.w / 2.0, w.h / 2.0);
  InvalidateRect(map->view->window, nullptr, FALSE);
}
void load_world() {
  World &w = map->world;
  json now = map->ea->get("mapWorld", { w.key });
  if (!now.is_object()) return;
  json colors = list(now, "colors");
  if (now.contains("rings")) {
    w.key = str(now, "key");
    json places = list(now, "places"), kinds = list(now, "kinds"), rings = list(now, "rings"), inside = list(now, "inside");
    w.shapes.clear(), w.within.clear(), w.ids.clear(), w.at.clear();
    w.cursor = -1;
    for (size_t i = 0; i < rings.size(); i++) {
      Shape s;
      s.place = places[i].get<std::string>(), s.kind = kinds[i].get<int>(), s.inside = inside[i].get<int>();
      s.rings = read_rings(rings[i]);
      w.shapes.push_back(std::move(s));
    }
    for (auto &o : list(now, "within")) w.within.push_back(read_rings(o));
    w.lines = read_rings(list(now, "lines"));
    // each place's middle: of its largest ring, over all its pieces
    ::std::map<std::string, std::pair<double, std::pair<double, double>>> mids;
    for (auto &s : w.shapes) {
      if (!s.kind) continue;
      for (auto &r : s.rings) {
        double a = 1e9, b = 1e9, c = -1e9, d = -1e9;
        for (size_t i = 0; i + 1 < r.size(); i += 2) a = std::min(a, r[i]), c = std::max(c, r[i]), b = std::min(b, r[i + 1]), d = std::max(d, r[i + 1]);
        double size = (c - a) * (d - b);
        auto &m = mids[s.place];
        if (size > m.first) m = { size, { (a + c) / 2, (b + d) / 2 } };
      }
    }
    for (auto &m : mids) w.ids.push_back(m.first), w.at.push_back(m.second.second.first), w.at.push_back(m.second.second.second);
    // the view is kept while land is being added
    std::string frame = list(now, "frame").dump();
    if (frame != w.frame && !(map->view->adding && w.fitted)) {
      w.frame = frame;
      for (int i = 0; i < 4 && i < (int)now["frame"].size(); i++) w.box[i] = now["frame"][i].get<double>();
      w.fitted = false;
    }
  }
  for (size_t i = 0; i < w.shapes.size() && i < colors.size(); i++) w.shapes[i].color = hex(colors[i].is_string() ? colors[i].get<std::string>() : "");
  if ((map->view->cities || map->view->towns || map->view->roads) && !w.asked) {
    w.asked = true;
    json refs = map->ea->get("mapWorldRefs");
    for (auto &p : list(refs, "places"))
      w.cities.push_back({ p[0].get<double>(), p[1].get<double>(), wide(p[2].get<std::string>()), p[3].get<double>(),
                           p[4].get<int>() == 1 || p[5].get<double>() >= 100, p[4].get<int>() == 1 });
    for (auto &r : list(refs, "roads")) {
      std::vector<double> all = r.get<std::vector<double>>();
      if (all.size() >= 6) w.roads.push_back({ std::max(0, std::min(2, (int)all[0])), all[1], std::vector<double>(all.begin() + 2, all.end()) });
    }
  }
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
    if (!map->borders) {
      if (w > 20 && h > 20) draw_world(w, h);
    } else if (!map->pieces.empty() && map->w > 0 && w > 20 && h > 20) {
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
  if (!map->borders) {
    World &world = map->world;
    if (!factor) world.fitted = world.moved = false;
    else if (world.fitted) {
      geo_zoom(&world.view, factor, x, y);
      world.moved = true;
    }
    InvalidateRect(map->view->window, nullptr, FALSE);
    return;
  }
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
  case WM_GETDLGCODE:
    if (map->view->selecting) return DLGC_WANTALLKEYS;
    break;
  case WM_KEYDOWN:
    if (!map->view->selecting || map->borders) break;
    if (w == VK_LEFT) step(-1, 0);
    else if (w == VK_RIGHT) step(1, 0);
    else if (w == VK_UP) step(0, -1);
    else if (w == VK_DOWN) step(0, 1);
    else if ((w == VK_RETURN || w == VK_SPACE) && map->world.cursor >= 0) {
      if (map->view->picked) map->view->picked(map->world.ids[map->world.cursor]);
    } else if (w == VK_ESCAPE) {
      if (map->view->stopped) map->view->stopped();
    } else if (w == VK_TAB) SetFocus(GetNextDlgTabItem(GetAncestor(window, GA_ROOT), window, GetKeyState(VK_SHIFT) < 0));
    return 0;
  case WM_LBUTTONDOWN:
    SetFocus(window);
    if (map->borders) {
      SetCapture(window);
      map->last[0] = -2;
      point("down", x, y);
      map->view->load(true);
    } else {
      SetCapture(window);
      map->world.dragging = false;
      map->world.downX = map->fromX = x, map->world.downY = map->fromY = y;
    }
    return 0;
  case WM_MOUSEMOVE:
    if (!map->borders && GetCapture() == window) {
      World &world = map->world;
      if (!world.dragging && fabs(x - world.downX) + fabs(y - world.downY) > 4) world.dragging = true;
      if (world.dragging && world.fitted) {
        geo_pan(&world.view, x - map->fromX, y - map->fromY);
        world.moved = true;
        map->fromX = x, map->fromY = y;
        InvalidateRect(window, nullptr, FALSE);
      }
    } else if (map->panning) {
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
    } else if (!map->borders && GetCapture() == window) {
      ReleaseCapture();
      if (map->world.dragging) return 0;
      if (const Shape *s = shape_at(x, y)) {
        std::string place = s->place;
        if (s->kind) {
          if (map->view->picked) map->view->picked(place);
        } else if (map->view->adding && map->view->add) map->view->add(place, GetKeyState(VK_SHIFT) < 0);
      }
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

void MapView::renew() {
  release(map->brush);
  release(map->rt);
  InvalidateRect(window, nullptr, FALSE);
}

// the shapes are asked for only when they change
void MapView::load(bool borders) {
  if (!borders) {
    if (map->borders) clear(), map->key.clear();
    map->borders = false;
    load_world();
    InvalidateRect(window, nullptr, FALSE);
    return;
  }
  std::string have = map->borders ? map->key : "";
  if (!map->borders) map->zoom = 1, map->panx = map->pany = 0;
  json now = map->ea->get("bordersMap", { have });
  if (!now.is_object()) return;
  if (now.contains("polys")) {
    clear();
    map->key = str(now, "key");
    map->borders = true;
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
  }
  json colors = list(now, "colors");
  for (size_t i = 0; i < map->pieces.size() && i < colors.size(); i++) map->pieces[i].color = hex(colors[i].is_string() ? colors[i].get<std::string>() : "");
  {
    release(map->lines);
    map->lines = path(list(now, "lines"), false);
    map->labels.clear();
    for (auto &l : list(now, "labels")) map->labels.push_back({ wide(str(l, "text")), (float)num(l, "x"), (float)num(l, "y") });
  }
  InvalidateRect(window, nullptr, FALSE);
}
