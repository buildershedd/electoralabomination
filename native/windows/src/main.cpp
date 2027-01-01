// The Windows window. Its controls are Windows' own (common controls), so it looks as the system it's on does:
// Aero on Windows 7, the flat look on 8, 10 and 11. Only the map is drawn here (map.cpp). Everything shown comes
// from the engine (engine.h); nothing is computed here.
#include "icons.h"
#include "intro.h"
#include "update.h"
#include "map.h"
#include "panel.h"
#include "picture.h"
#include <commdlg.h>
#include "ribbon.h"
#include <dwmapi.h>
#include "util.h"
#include <commctrl.h>
#include <uxtheme.h>
#include <windowsx.h>
#include <algorithm>
#include <cmath>
#include <map>

enum { LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAY_NEO, LAY_COMMAND, LAYS };
static const char *LAY_ID[] = { "mac", "ribbon", "classic", "ballot", "neo", "command" };
enum { TOOL_FLAT, TOOL_GLOBE, TOOL_ADD, TOOL_OTHER, TOOL_CLEAR, TOOL_SELECT, TOOL_CITIES, TOOL_TOWNS, TOOL_ROADS, TOOLS };
static const char *TOOL_KEY[] = { "view.flat", "view.globe", "view.addLand", "view.otherLand", "view.clear", "px.select", "map.cities", "map.towns", "map.roads" };
enum { ID_SCREENS = 1, ID_AGAIN, ID_UNDO, ID_RESET, ID_COPY, ID_PASTE, ID_SAVE, ID_OPEN, ID_SCREEN = 100 };
#define WM_REFRESH (WM_APP + 1)
#define WM_UPDATE (WM_APP + 2)

struct Row {
  std::string color, name, a, b, place;
  bool heading = false;
  json pic = {};
  bool operator==(const Row &o) const { return color == o.color && name == o.name && a == o.a && b == o.b && place == o.place && heading == o.heading && pic == o.pic; }
};

static struct App {
  Engine ea;
  MapView map;
  HWND window = nullptr, bar = nullptr, tabs = nullptr, list = nullptr, log = nullptr, entry = nullptr;
  HWND zoomIn = nullptr, zoomOut = nullptr, zoomFit = nullptr;
  HWND tools[TOOLS] = {};
  Panel settings, page, strip, head, over;
  Ribbon ribbon;
  int windows = 7; // 7, 8, 10 or 11
  HIMAGELIST swatches = nullptr;
  std::map<std::string, int> swatch;
  std::map<std::string, std::string> words;
  std::string prefs, pageId, shownPage, open, shownCommand;
  int layout = LAY_MAC, tab = 0;
  bool pending = false, painting = false;
  // what the engine last said
  json ballot, results, pageNow;
  json card, cardMap; // Weekly Elections' card (EA.weeklyCard), and the map behind its faces
  std::vector<Row> rows, filled;
  std::vector<Row> tiles;
  std::string placeName;
  LPARAM release = 0; // a release waiting for the film to end
} app;

static const std::string &tr(const std::string &key) {
  auto i = app.words.find(key);
  if (i == app.words.end()) i = app.words.emplace(key, app.ea.call("t", { key })).first;
  return i->second;
}
static std::wstring wtr(const std::string &key) { return wide(tr(key)); }
static std::string format(const char *how, double v, int digits) { return app.ea.call(how, { v, digits }); }
static COLORREF colour(const std::string &s) {
  unsigned v = s.size() == 7 && s[0] == '#' ? (unsigned)strtoul(s.c_str() + 1, nullptr, 16) : 0x888888;
  return RGB(v >> 16, (v >> 8) & 255, v & 255);
}

// after the control that asked has finished with its message
static void later() {
  if (app.pending) return;
  app.pending = true;
  PostMessageW(app.window, WM_REFRESH, 0, 0);
}
static void act(const std::string &type, const json &value = nullptr) {
  app.ea.call("act", { json({ { "type", type }, { "value", value } }).dump() });
  later();
}
static void open_page(const std::string &id) {
  app.pageId = id;
  later();
}
static void clipboard(const std::string &s) {
  std::wstring w = wide(s);
  if (!OpenClipboard(app.window)) return;
  EmptyClipboard();
  HGLOBAL h = GlobalAlloc(GMEM_MOVEABLE, (w.size() + 1) * sizeof(wchar_t));
  memcpy(GlobalLock(h), w.c_str(), (w.size() + 1) * sizeof(wchar_t));
  GlobalUnlock(h);
  SetClipboardData(CF_UNICODETEXT, h);
  CloseClipboard();
}
static std::string pasted() {
  std::string out;
  if (!OpenClipboard(app.window)) return out;
  HANDLE h = GetClipboardData(CF_UNICODETEXT);
  if (h) {
    out = narrow((const wchar_t *)GlobalLock(h));
    GlobalUnlock(h);
  }
  CloseClipboard();
  return out;
}
// a page's control was used; value: what it was set to, or discarded
static void send(const json &item, const json &value) {
  json a = item.contains("args") && item["args"].is_object() ? item["args"] : json::object();
  a["type"] = str(item, "action");
  if (!value.is_discarded()) a["value"] = value;
  json out = app.ea.get("pageAct", { a.dump() });
  if (!str(out, "open").empty()) open_page(str(out, "open"));
  else later();
}

// ── the controls wanted ──
struct Column {
  std::vector<Spec> &to;
  int x, y, w;
  Spec &add(Spec::Kind kind, int height, int gap = 2) {
    Spec s;
    s.kind = kind, s.x = x, s.y = y, s.w = w, s.h = height;
    to.push_back(s);
    y += height + px(gap);
    return to.back();
  }
  void text(const std::string &t, int font = FONT_PLAIN, bool dim = false, int gap = 2) {
    std::wstring ws = wide(t);
    Spec &s = add(Spec::TEXT, text_height(ws, w, font), gap);
    s.text = ws, s.font = font, s.dim = dim;
  }
  void combo(const json &options, const std::string &now, const std::string &name, std::function<void(const std::string &)> pick) {
    Spec &s = add(Spec::COMBO, px(24), 8);
    std::vector<std::string> values;
    for (auto &o : options) {
      if (str(o, "value") == now) s.chosen = (int)values.size();
      values.push_back(str(o, "value"));
      s.items.push_back(wide(str(o, "label")));
    }
    s.text = wide(name);
    s.pick = [values, pick](int i) {
      if (i >= 0 && i < (int)values.size()) pick(values[i]);
    };
  }
  void slider(const json &c, const std::string &name, std::function<void(double)> set) {
    double min = num(c, "min"), max = num(c, "max"), step = num(c, "step");
    std::wstring shown = wide(str(c, "display"));
    int room = std::max(px(52), text_width(shown, FONT_PLAIN) + px(6)), row = y;
    Spec &s = add(Spec::SLIDER, px(28), 6);
    s.w = w - room;
    s.text = wide(name);
    s.steps = step > 0 ? (int)std::lround((max - min) / step) : 0;
    s.at = step > 0 ? (int)std::lround((num(c, "value") - min) / step) : 0;
    s.pick = [set, min, step](int at) { set(min + at * step); };
    Spec v;
    v.x = x + w - room, v.y = row + px(5), v.w = room, v.h = px(18), v.text = shown, v.right = true;
    to.push_back(v);
  }
  void check(const std::string &label, bool on, const std::string &color, std::function<void(bool)> set) {
    std::wstring ws = wide(label);
    int inset = color.empty() ? 0 : px(16), height = std::max(px(18), text_height(ws, w - px(22) - inset, FONT_PLAIN) + px(2));
    if (!color.empty()) swatch(color, x, y + px(4));
    Spec &s = add(Spec::CHECK, height, 6);
    s.x += inset, s.w -= inset;
    s.text = ws, s.on = on, s.toggle = set;
  }
  // a face or symbol, at (at_x, at_y)
  void face(const json &pic, int size, int at_x, int at_y, const std::string &name);
  void swatch(const std::string &color, int at_x, int at_y) {
    Spec s;
    s.kind = Spec::SWATCH, s.x = at_x, s.y = at_y, s.w = px(10), s.h = px(10), s.colour = colour(color);
    to.push_back(s);
  }
};

static std::wstring folder();
void Column::face(const json &pic, int size, int at_x, int at_y, const std::string &name) {
  Spec s;
  s.kind = Spec::PICTURE, s.x = at_x, s.y = at_y, s.w = size, s.h = size, s.text = wide(name);
  s.picture = picture(pic, size, folder(), GetSysColor(COLOR_WINDOW));
  if (s.picture) to.push_back(s);
}
// the picture `key` holds, if it holds one
static json picture_of(const json &o, const char *key) {
  auto i = o.is_object() ? o.find(key) : o.end();
  return i != o.end() && i->is_object() ? *i : json();
}

static void control(Column &col, const json &c, const std::string &caption) {
  std::string kind = str(c, "kind"), label = str(c, "label"), action = str(c, "action");
  if (kind == "note") return;
  if (kind == "toggle") return col.check(label, yes(c, "value"), "", [action](bool on) { act(action, on); });
  if (!label.empty()) col.text(label, FONT_PLAIN, true);
  std::string name = label.empty() ? caption : label;
  if (kind == "slider") col.slider(c, name, [action](double v) { act(action, v); });
  else col.combo(list(c, "options"), str(c, "value"), name, [action](const std::string &v) { act(action, v); });
}
static void section(Column &col, const json &s) {
  col.text(str(s, "caption"), FONT_BOLD, false, 4);
  for (auto &c : list(s, "controls")) control(col, c, str(s, "caption"));
  col.y += px(8);
}

static void play_intro(int kind, bool asked);
static void item(Column &col, const json &it) {
  std::string kind = str(it, "kind"), label = str(it, "label");
  if (kind == "head") {
    col.y += px(6);
    col.text(str(it, "text"), FONT_BOLD, false, 4);
  } else if (kind == "note") {
    col.text(str(it, "text"), yes(it, "strong") ? FONT_BOLD : FONT_PLAIN, !yes(it, "strong"), 8);
  } else if (kind == "picture") {
    json pic = picture_of(it, "pic");
    if (pic.is_null()) return;
    col.face(pic, px(96), col.x + (col.w - px(96)) / 2, col.y, label);
    col.y += px(96) + px(8);
  } else if (kind == "row") {
    std::string open = str(it, "open"), color = str(it, "color"), joined;
    for (auto &v : list(it, "values")) joined += (joined.empty() ? "" : "   ") + v.get<std::string>();
    json pic = picture_of(it, "pic");
    int inset = !pic.is_null() ? px(28) : color.empty() ? 0 : px(16);
    if (!pic.is_null()) col.face(pic, px(22), col.x, col.y + (open.empty() ? 0 : px(3)), label);
    else if (!color.empty()) col.swatch(color, col.x, col.y + (open.empty() ? px(4) : px(9)));
    std::wstring name = wide(label), values = wide(joined);
    int wv = joined.empty() ? 0 : text_width(values, FONT_PLAIN);
    if (!open.empty()) { // a row that goes somewhere is a button
      std::wstring both = name + (values.empty() ? L"" : L"   " + values) + L"   ›";
      Spec &s = col.add(Spec::BUTTON, std::max(px(28), text_height(both, col.w - inset - px(16), FONT_PLAIN) + px(10)), 3);
      s.x += inset, s.w -= inset, s.left = true;
      s.text = both;
      s.press = [open] { open_page(open); };
    } else if (text_width(name, FONT_PLAIN) + wv + inset + px(16) > col.w) { // too long to share a line
      int x = col.x, w = col.w;
      col.x += inset, col.w -= inset;
      col.text(label);
      col.text(joined, FONT_PLAIN, true, 6);
      col.x = x, col.w = w;
    } else {
      int y = col.y;
      Spec &s = col.add(Spec::TEXT, px(18), 6);
      s.x += inset, s.w -= inset + wv + px(8);
      s.text = name;
      Spec v;
      v.x = col.x + col.w - wv - px(2), v.y = y, v.w = wv + px(2), v.h = px(18), v.text = values, v.right = true;
      col.to.push_back(v);
    }
  } else if (kind == "button") {
    std::wstring text = wide(label);
    Spec &s = col.add(Spec::BUTTON, std::max(px(26), text_height(text, col.w - px(20), FONT_PLAIN) + px(10)), 6);
    s.text = text, s.enabled = !yes(it, "disabled");
    json copy = it;
    s.press = [copy] {
      if (copy.contains("copy")) clipboard(str(copy, "copy"));
      else if (copy.contains("open")) open_page(str(copy, "open"));
      else send(copy, json(json::value_t::discarded));
    };
  } else if (kind == "image") {
    Spec &s = col.add(Spec::BUTTON, px(28), 8);
    s.text = wide(label);
    json copy = it;
    s.press = [copy] {
      wchar_t path[MAX_PATH] = L"";
      OPENFILENAMEW f = {};
      f.lStructSize = sizeof f;
      f.hwndOwner = app.window;
      f.lpstrFilter = L"*.png;*.jpg;*.jpeg;*.bmp;*.gif\0*.png;*.jpg;*.jpeg;*.bmp;*.gif\0";
      f.lpstrFile = path, f.nMaxFile = MAX_PATH;
      f.Flags = OFN_NOCHANGEDIR | OFN_FILEMUSTEXIST;
      if (!GetOpenFileNameW(&f)) return;
      const std::string picked = square_jpeg(path);
      if (!picked.empty()) send(copy, json(picked));
    };
  } else if (kind == "toggle") {
    json copy = it;
    col.check(label, yes(it, "value"), str(it, "color"), [copy](bool on) { send(copy, on); });
  } else {
    if (!label.empty()) col.text(label, FONT_PLAIN, true);
    json copy = it;
    if (kind == "slider") col.slider(it, label, [copy](double v) { send(copy, v); });
    else if (kind == "text") {
      Spec &s = col.add(Spec::FIELD, px(24), 8);
      s.text = wide(str(it, "value"));
      s.enter = [copy](const std::wstring &v) { send(copy, narrow(v)); };
    } else col.combo(list(it, "options"), str(it, "value"), label, [copy](const std::string &v) { send(copy, v); });
  }
}

static std::vector<Spec> page_specs(int w) {
  std::vector<Spec> out;
  Column col{ out, px(8), px(8), w - px(16) };
  std::string back = str(app.pageNow, "back");
  std::wstring close = wtr(back.empty() ? "ib.close" : "menu.back");
  int bw = text_width(close, FONT_PLAIN) + px(24);
  Spec title;
  title.x = col.x, title.y = col.y + px(3), title.w = col.w - bw - px(8), title.h = text_height(wide(str(app.pageNow, "title")), title.w, FONT_HEAD);
  title.text = wide(str(app.pageNow, "title")), title.font = FONT_HEAD;
  Spec button;
  button.kind = Spec::BUTTON, button.x = col.x + col.w - bw, button.y = col.y, button.w = bw, button.h = px(26), button.text = close;
  button.press = [back] { open_page(back); };
  out.push_back(title);
  out.push_back(button);
  col.y += std::max(title.h, button.h) + px(12);
  for (auto &it : list(app.pageNow, "items")) item(col, it);
  if (app.pageId == "settings") {
    Spec watch;
    watch.kind = Spec::BUTTON, watch.x = col.x, watch.y = col.y + px(8), watch.w = px(180), watch.h = px(26), watch.text = wide(str(app.ea.get("intro"), "watch"));
    watch.press = [] { play_intro(1, true); };
    out.push_back(watch);
    col.y = watch.y + watch.h + px(8);
  }
  return out;
}
// ── Weekly Elections' card: the first thing in each layout's controls, as it is first on the website's menu ──
// (these screens have no start screen of maps to put it on)
static std::string card_words(bool names) {
  std::string words = str(app.card, "title");
  if (!str(app.card, "phase").empty()) words += (names ? ", " : "\n") + str(app.card, "phase");
  if (names)
    for (auto &n : list(app.card, "names")) words += ", " + n.get<std::string>();
  return words;
}
static HBITMAP card_bitmap(int w, int h) {
  const std::string size = std::to_string(w) + "x" + std::to_string(h);
  if (!app.cardMap.is_object() || str(app.cardMap, "size") != size) {
    app.cardMap = app.ea.get("startPicture", { "weekly", std::to_string(w), std::to_string(h) });
    if (app.cardMap.is_object()) app.cardMap["size"] = size;
  }
  return card_picture(app.cardMap, list(app.card, "faces"), w, h, folder());
}
static void weekly_picture(Column &col, int x, int y, int w, int h) {
  Spec s;
  s.kind = Spec::PICTURE, s.x = x, s.y = y, s.w = w, s.h = h, s.text = wide(card_words(true));
  s.picture = card_bitmap(w, h);
  s.press = [] { open_page("weekly"); };
  if (s.picture) col.to.push_back(s);
}
static void weekly_button(Column &col, int x, int y, int w, int h) {
  Spec s;
  s.kind = Spec::BUTTON, s.x = x, s.y = y, s.w = w, s.h = h, s.text = wide(card_words(false));
  s.press = [] { open_page("weekly"); };
  col.to.push_back(s);
}
// the picture with the name and phase under it
static void weekly_card(Column &col) {
  if (!app.card.is_object()) return;
  const int h = col.w * 29 / 52;
  weekly_picture(col, col.x, col.y, col.w, h);
  weekly_button(col, col.x, col.y + h + px(4), col.w, px(42));
  col.y += h + px(4) + px(42) + px(10);
}
static std::vector<Spec> settings_specs(int w) {
  std::vector<Spec> out;
  Column col{ out, px(4), px(4), w - px(10) };
  weekly_card(col);
  for (auto &s : app.ballot) section(col, s);
  return out;
}
// Classic: the sections side by side, wrapped to the width
static std::vector<Spec> across_specs(int w) {
  std::vector<Spec> out;
  int gap = px(16), left = px(4);
  if (app.card.is_object()) { // the card stands at the left, beside every row
    Column col{ out, left, px(4), px(190) };
    weekly_card(col);
    left += px(190) + gap;
  }
  int each = px(190), in_row = std::max(1, (w - left - px(4)) / (each + gap));
  each = (w - left - px(4)) / in_row - gap;
  int y = px(4), lowest = y, i = 0;
  for (auto &s : app.ballot) {
    Column col{ out, left + (i % in_row) * (each + gap), y, each };
    section(col, s);
    lowest = std::max(lowest, col.y);
    if (++i % in_row == 0) y = lowest;
  }
  return out;
}
// Ribbon: the chosen tab's controls in a row
static std::vector<Spec> ribbon_specs() {
  std::vector<Spec> out;
  if (!app.ballot.is_array() || app.ballot.empty()) return out;
  json s = app.ballot[std::max(0, std::min(app.tab, (int)app.ballot.size() - 1))];
  int x = px(8);
  if (app.card.is_object()) { // the card, on every tab: its picture and, beside it, its name and phase
    Column col{ out, x, px(4), px(200) };
    weekly_picture(col, x, px(4), px(104), px(58));
    weekly_button(col, x + px(108), px(4), px(112), px(58));
    x += px(236);
  }
  for (auto &c : list(s, "controls")) {
    if (str(c, "kind") == "note") continue;
    Column col{ out, x, px(6), px(200) };
    control(col, c, str(s, "caption"));
    x += px(216);
  }
  return out;
}
// Neo: a box a party across the top
static std::vector<Spec> tile_specs(int w) {
  std::vector<Spec> out;
  if (app.tiles.empty()) return out;
  int gap = px(8), each = (w - gap * ((int)app.tiles.size() + 1)) / (int)app.tiles.size(), x = gap;
  for (auto &t : app.tiles) {
    Spec box;
    box.kind = Spec::GROUP, box.x = x, box.y = 0, box.w = each, box.h = px(78), box.text = wide(t.name);
    out.push_back(box);
    Spec seats;
    seats.x = x + px(10), seats.y = px(18), seats.w = each - px(20), seats.h = px(38), seats.text = wide(t.b), seats.font = FONT_HUGE;
    out.push_back(seats);
    Spec vote;
    vote.x = x + px(10), vote.y = px(56), vote.w = each - px(30), vote.h = px(18), vote.text = wide(t.a), vote.dim = true;
    out.push_back(vote);
    Spec mark;
    mark.kind = Spec::SWATCH, mark.x = x + each - px(18), mark.y = px(60), mark.w = px(10), mark.h = px(10), mark.colour = colour(t.color);
    out.push_back(mark);
    x += each + gap;
  }
  return out;
}

// Windows 11's ribbon, with the tabs and groups of the web's: each setting's section a named group
static bool fluent() { return app.windows >= 11 && app.layout == LAY_RIBBON; }
static void arrange();
static void screens_menu(const RECT &at);
static void command(int id);
static void play_intro(int kind, bool asked);
static const json *section_of(const char *id) {
  for (auto &s : app.ballot)
    if (str(s, "id") == id) return &s;
  return nullptr;
}
static RibItem rib_button(RibItem::Kind kind, const std::string &text, wchar_t glyph, std::function<void()> press) {
  RibItem i;
  i.kind = kind, i.text = wide(text), i.glyph = glyph, i.press = press;
  return i;
}
static void rib_section(RibSpec &spec, const char *id) {
  const json *s = section_of(id);
  if (!s) return;
  RibGroup group;
  group.caption = wide(str(*s, "caption"));
  for (auto &c : list(*s, "controls")) {
    std::string kind = str(c, "kind"), label = str(c, "label"), action = str(c, "action"), value = str(c, "value");
    if (kind == "note") continue;
    std::string name = label.empty() ? str(*s, "caption") : label;
    json options = list(c, "options");
    if (kind == "toggle") {
      bool on = yes(c, "value");
      RibItem i = rib_button(RibItem::TOGGLE, label, 0, [action, on] { act(action, !on); });
      i.on = on;
      group.items.push_back(i);
    } else if (kind == "slider") {
      RibItem i;
      double min = num(c, "min"), max = num(c, "max"), step = num(c, "step");
      i.kind = RibItem::SLIDER, i.name = wide(name), i.value = wide(str(c, "display"));
      i.steps = step > 0 ? (int)std::lround((max - min) / step) : 0;
      i.at = step > 0 ? (int)std::lround((num(c, "value") - min) / step) : 0;
      i.pick = [action, min, step](int at) { act(action, min + at * step); };
      group.items.push_back(i);
    } else if (kind != "menu" && options.size() <= 3) { // a few choices: each its own button, the chosen one lit
      for (auto &o : options) {
        std::string v = str(o, "value");
        RibItem i = rib_button(RibItem::TOGGLE, str(o, "label"), 0, [action, v] { act(action, v); });
        i.on = v == value;
        group.items.push_back(i);
      }
    } else {
      RibItem i;
      std::vector<std::string> values;
      for (auto &o : options) {
        if (str(o, "value") == value) i.chosen = (int)values.size();
        values.push_back(str(o, "value"));
        i.items.push_back(wide(str(o, "label")));
      }
      i.kind = RibItem::DROP, i.name = wide(name), i.text = wide(name);
      i.pick = [action, values](int k) {
        if (k >= 0 && k < (int)values.size()) act(action, values[k]);
      };
      group.items.push_back(i);
    }
  }
  if (!group.items.empty()) spec.groups.push_back(group);
}
static RibSpec fluent_spec() {
  RibSpec spec;
  spec.file = wtr("rib.file");
  spec.menu = [](RECT at) { screens_menu(at); };
  spec.tabs = { wtr("rib.home"), wtr("rib.rules"), wtr("rib.voters"), wtr("rib.tools") };
  spec.tab = std::max(0, std::min(app.tab, (int)spec.tabs.size() - 1));
  spec.choose = [](int t) { app.tab = t; };
  spec.share = rib_button(RibItem::SMALL, tr("mac.copyCode"), 0xE72D, [] { command(ID_COPY); });
  spec.open = rib_button(RibItem::SMALL, tr("mac.pasteCode"), 0xE77F, [] { command(ID_PASTE); });
  if (spec.tab == 0) {
    if (app.card.is_object()) { // Weekly Elections first: its picture and button, the phase named under them
      RibGroup weekly;
      weekly.caption = wide(str(app.card, "phase"));
      RibItem photo = rib_button(RibItem::PHOTO, card_words(true), 0, [] { open_page("weekly"); });
      photo.picture_w = px(118), photo.picture_h = px(66), photo.picture = card_bitmap(photo.picture_w, photo.picture_h);
      if (photo.picture) weekly.items.push_back(photo);
      weekly.items.push_back(rib_button(RibItem::BIG, str(app.card, "title"), 0xE73A, [] { open_page("weekly"); }));
      spec.groups.push_back(weekly);
    }
    RibGroup scenario;
    scenario.caption = wtr("rd.scenario");
    scenario.items = { rib_button(RibItem::BIG, tr("mac.resimulate"), 0xE72C, [] { command(ID_AGAIN); }),
                       rib_button(RibItem::SMALL, tr("foot.undo"), 0xE7A7, [] { command(ID_UNDO); }),
                       rib_button(RibItem::SMALL, tr("tty.reset"), 0xE777, [] { command(ID_RESET); }) };
    spec.groups.push_back(scenario);
    for (const char *id : { "decade", "chamber", "places" }) rib_section(spec, id);
  } else if (spec.tab == 1) {
    for (const char *id : { "size", "system" }) rib_section(spec, id);
  } else if (spec.tab == 2) {
    for (const char *id : { "baseline", "mood", "issues" }) rib_section(spec, id);
  } else { // the other screens
    RibGroup screens;
    screens.caption = wtr("rib.tools");
    for (auto &e : app.ea.get("menu")) {
      std::string id = str(e, "id");
      wchar_t glyph = id == "parties" ? 0xE716 : id == "tickets" ? 0xE77B : id == "issues" ? 0xE8FD : id == "coalition" ? 0xE902
                    : id == "simulate" ? 0xE9D2 : id == "night" ? 0xE708 : id == "borders" ? 0xE70F : id == "infobox" ? 0xE946
                    : id == "settings" ? 0xE713 : 0xE8A5;
      screens.items.push_back(rib_button(RibItem::BIG, str(e, "label"), glyph, [id] { open_page(id); }));
    }
    spec.groups.push_back(screens);
  }
  return spec;
}

// ── the results ──
static int swatch_index(const std::string &color, const json &pic) {
  const std::string key = pic.is_object() ? pic.dump() : color;
  auto i = app.swatch.find(key);
  if (i != app.swatch.end()) return i->second;
  if (pic.is_object())
    if (HBITMAP face = picture(pic, px(20), folder(), GetSysColor(COLOR_WINDOW))) return app.swatch[key] = ImageList_Add(app.swatches, face, nullptr);
  int size = px(20);
  HDC screen = GetDC(nullptr), dc = CreateCompatibleDC(screen);
  HBITMAP b = CreateCompatibleBitmap(screen, size, size);
  HGDIOBJ old = SelectObject(dc, b);
  RECT all = { 0, 0, size, size }, dot = { px(5), px(5), px(15), px(15) };
  FillRect(dc, &all, GetSysColorBrush(COLOR_WINDOW));
  HBRUSH brush = CreateSolidBrush(colour(color));
  FillRect(dc, &dot, brush);
  DeleteObject(brush);
  SelectObject(dc, old);
  int n = ImageList_Add(app.swatches, b, nullptr);
  DeleteObject(b);
  DeleteDC(dc);
  ReleaseDC(nullptr, screen);
  return app.swatch[key] = n;
}
static void fill_list() {
  RECT c;
  GetClientRect(app.list, &c);
  // the figures are as wide as the widest; the name has what's left
  int wa = px(40), wb = 0;
  for (auto &r : app.rows) {
    wa = std::max(wa, text_width(wide(r.a), FONT_PLAIN) + px(16));
    if (!r.b.empty()) wb = std::max(wb, text_width(wide(r.b), FONT_PLAIN) + px(16));
  }
  int room = std::max(px(60), (int)c.right - wa - wb - 1);
  ListView_SetColumnWidth(app.list, 0, room);
  ListView_SetColumnWidth(app.list, 1, wa);
  ListView_SetColumnWidth(app.list, 2, wb);
  if (app.rows == app.filled) return;
  SendMessageW(app.list, WM_SETREDRAW, FALSE, 0);
  int at = ListView_GetTopIndex(app.list);
  ListView_DeleteAllItems(app.list);
  for (size_t i = 0; i < app.rows.size(); i++) {
    Row &r = app.rows[i];
    std::wstring name = wide(r.name), a = wide(r.a), b = wide(r.b);
    LVITEMW item = {};
    item.mask = LVIF_TEXT | LVIF_IMAGE;
    item.iItem = (int)i;
    item.pszText = &name[0];
    item.iImage = r.heading ? I_IMAGENONE : swatch_index(r.color, r.pic);
    SendMessageW(app.list, LVM_INSERTITEMW, 0, (LPARAM)&item);
    LVITEMW sub = {};
    sub.mask = LVIF_TEXT;
    sub.iItem = (int)i;
    sub.iSubItem = 1, sub.pszText = &a[0];
    SendMessageW(app.list, LVM_SETITEMW, 0, (LPARAM)&sub);
    sub.iSubItem = 2, sub.pszText = &b[0];
    SendMessageW(app.list, LVM_SETITEMW, 0, (LPARAM)&sub);
  }
  if (at > 0) ListView_EnsureVisible(app.list, std::min(at + ListView_GetCountPerPage(app.list) - 1, (int)app.rows.size() - 1), FALSE);
  SendMessageW(app.list, WM_SETREDRAW, TRUE, 0);
  InvalidateRect(app.list, nullptr, TRUE);
  app.filled = app.rows;
}

static void load_results() {
  app.rows.clear(), app.tiles.clear();
  app.results = app.ea.get("results");
  json parties = list(app.results, "parties");
  auto party = [&](int j) { return j >= 0 && j < (int)parties.size() ? parties[j] : json::object(); };
  if (!app.open.empty()) {
    json p = app.ea.get("place", { app.open });
    if (!p.is_object()) app.open.clear();
    else {
      app.placeName = str(p, "name");
      json shares = list(p, "shares"), seats = list(p, "seats"), ds = list(p, "districts");
      for (size_t j = 0; j < parties.size() && j < shares.size(); j++) {
        double share = shares[j].get<double>(), n = j < seats.size() ? seats[j].get<double>() : 0;
        if (share > 0.05) app.rows.push_back({ str(parties[j], "color"), str(parties[j], "name"), format("pct", share, 1), n > 0 ? format("num", n, 0) : "", "" });
      }
      for (auto &d : ds) {
        int w = (int)num(d, "winner");
        if (ds.size() < 2 || w < 0) continue;
        std::string name = str(d, "name");
        if (name.empty()) name = tr("sp.district") + " " + std::to_string((int)num(d, "n"));
        app.rows.push_back({ str(party(w), "color"), name, str(party(w), "short") + " +" + format("pct", num(d, "margin") * 100, 1), "", "" });
      }
    }
  }
  for (auto &p : parties) {
    double seats = num(p, "seats"), vote = num(p, "vote");
    if (!yes(p, "onBallot") || (seats == 0 && vote < 0.5)) continue;
    if (app.open.empty()) app.rows.push_back({ str(p, "color"), str(p, "name"), format("pct", vote, 1), format("num", seats, 0), "", false, picture_of(p, "pic") });
    if (seats > 0 && app.tiles.size() < 8) app.tiles.push_back({ str(p, "color"), str(p, "short"), format("pct", vote, 1), format("num", seats, 0), "" });
  }
  if (!app.open.empty()) return;
  Row heading;
  heading.name = tr("sp.closest"), heading.heading = true;
  app.rows.push_back(heading);
  json close = list(app.results, "closest");
  for (size_t i = 0; i < close.size() && i < 8; i++) {
    json c = close[i], w = party((int)num(c, "winner"));
    std::string name = str(c, "name"), label = str(c, "label");
    if (!label.empty()) name += " · " + label;
    app.rows.push_back({ str(w, "color"), name, str(w, "short") + " +" + format("pct", num(c, "margin") * 100, 1), "", str(c, "place") });
  }
}

// ── where everything goes ──
static void show(HWND h, bool yes_) { ShowWindow(h, yes_ ? SW_SHOW : SW_HIDE); }
static void place(HWND h, int x, int y, int w, int h_) {
  MoveWindow(h, x, y, std::max(0, w), std::max(0, h_), TRUE);
  show(h, w > 0 && h_ > 0);
}
static void middle(int x, int y, int w, int h) {
  int top = y;
  std::vector<Spec> head;
  if (!app.painting) {
    Column col{ head, 0, 0, w };
    json won = picture_of(app.results, "winner");
    if (!won.is_null()) {
      col.face(won, px(64), 0, 0, str(app.results, "headline"));
      col.x = px(76), col.w = w - px(76);
    }
    col.text(str(app.results, "headline"), FONT_BIG);
    col.text(str(app.results, "sub"), FONT_PLAIN, true, 0);
    y += std::max(col.y, won.is_null() ? 0 : px(64)) + px(10); // the panel adds its own margin: no scroll bar for it
  }
  app.head.place(x, top, w, y - top);
  app.head.show(head);
  // the map's tools, under it, wrapped to its width; See-through is the globe's
  int rows = 0, tx = 0, row = px(30);
  std::vector<RECT> at(TOOLS, RECT{ 0, 0, 0, 0 });
  if (!app.painting)
    for (int i = 0; i < TOOLS; i++) {
      if (i == TOOL_CLEAR && !app.map.globe) continue;
      int bw = text_width(wtr(TOOL_KEY[i]), FONT_PLAIN) + px(22);
      if (tx && tx + bw > w) rows++, tx = 0;
      at[i] = { tx, rows * row, bw, px(26) };
      tx += bw + (i == TOOL_FLAT || i == TOOL_CITIES || i == TOOL_TOWNS ? 0 : px(8));
    }
  int under = app.painting ? 0 : (rows + 1) * row;
  place(app.map.window, x, y, w, top + h - y - under);
  for (int i = 0; i < TOOLS; i++) {
    place(app.tools[i], x + at[i].left, top + h - under + px(4) + at[i].top, at[i].right, at[i].bottom);
    const bool on[TOOLS] = { !app.map.globe, app.map.globe, app.map.adding, app.map.otherLand, app.map.seeThrough, app.map.selecting, app.map.cities, app.map.towns, app.map.roads };
    SendMessageW(app.tools[i], BM_SETCHECK, on[i] ? BST_CHECKED : BST_UNCHECKED, 0);
  }
  RECT c;
  GetClientRect(app.map.window, &c);
  HWND zooms[] = { app.zoomIn, app.zoomOut, app.zoomFit };
  for (int i = 0; i < 3; i++) place(zooms[i], c.right - px(34), px(4) + i * px(32), px(30), px(28));
}
static void results_at(int x, int y, int w, int h) {
  if (!app.open.empty()) {
    std::vector<Spec> head;
    std::wstring close = wtr("mac.close");
    int bw = text_width(close, FONT_PLAIN) + px(24);
    Spec name;
    name.x = px(4), name.y = px(4), name.w = w - bw - px(12), name.h = px(24), name.text = wide(app.placeName), name.font = FONT_HEAD;
    head.push_back(name);
    Spec button;
    button.kind = Spec::BUTTON, button.x = w - bw, button.y = px(2), button.w = bw, button.h = px(26), button.text = close;
    button.press = [] {
      app.open.clear();
      later();
    };
    head.push_back(button);
    app.over.place(x, y, w, px(34));
    app.over.show(head);
    y += px(34), h -= px(34);
  } else app.over.place(x, y, 0, 0);
  place(app.list, x, y, w, h);
  fill_list();
}
static void arrange() {
  RECT c, b;
  GetClientRect(app.window, &c);
  SendMessageW(app.bar, TB_AUTOSIZE, 0, 0);
  GetWindowRect(app.bar, &b);
  int m = px(8), left = m, top = (b.bottom - b.top) + m, right = c.right - m, bottom = c.bottom - m;
  const bool office = fluent(); // Windows 11's ribbon takes the toolbar's place, on every screen
  show(app.bar, !office);
  show(app.ribbon.window, office);
  // and the title bar takes its colour (older Windows ignore this)
  COLORREF caption = office ? RGB(243, 243, 243) : 0xFFFFFFFF;
  DwmSetWindowAttribute(app.window, 35 /* DWMWA_CAPTION_COLOR */, &caption, sizeof caption);
  if (office) {
    place(app.ribbon.window, 0, 0, c.right, app.ribbon.height());
    app.ribbon.show(fluent_spec());
    top = app.ribbon.height() + (app.ribbon.collapsed ? m : 0);
  }
  bool paged = !app.pageId.empty(), command = !paged && app.layout == LAY_COMMAND;
  bool across = !paged && !office && (app.layout == LAY_RIBBON || app.layout == LAY_CLASSIC), neo = !paged && app.layout == LAY_NEO;
  show(app.tabs, !paged && app.layout == LAY_RIBBON && !office);
  if (!across && !neo) app.strip.place(0, 0, 0, 0), app.strip.show({});
  if (!paged) app.page.place(0, 0, 0, 0), app.page.show({});
  place(app.log, left, bottom - px(130), right - left, command ? px(98) : 0);
  place(app.entry, left, bottom - px(26), right - left, command ? px(26) : 0);
  if (command) bottom -= px(138);
  if (neo) {
    app.strip.place(left, top, right - left, px(80));
    app.strip.show(tile_specs(right - left));
    top += px(86);
  } else if (across && app.layout == LAY_RIBBON) {
    place(app.tabs, left, top, right - left, px(96));
    RECT in = { left, top, right, top + px(96) };
    TabCtrl_AdjustRect(app.tabs, FALSE, &in);
    app.strip.place(in.left, in.top, in.right - in.left, in.bottom - in.top);
    SetWindowPos(app.strip.window, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
    app.strip.show(ribbon_specs());
    top += px(104);
  } else if (across) {
    std::vector<Spec> specs = across_specs(right - left - GetSystemMetrics(SM_CXVSCROLL));
    int tall = 0;
    for (auto &s : specs) tall = std::max(tall, s.y + s.h + px(8));
    tall = std::min(tall, std::min(px(230), (bottom - top) / 2));
    app.strip.place(left, top, right - left, tall);
    app.strip.show(specs);
    top += tall + m;
  }
  if (paged) { // a screen of its own: its controls beside the map
    int pw = std::min(px(400), (right - left) * 45 / 100);
    app.settings.place(0, 0, 0, 0);
    app.over.place(0, 0, 0, 0);
    show(app.list, false);
    app.page.place(left, top, pw, bottom - top);
    app.page.show(page_specs(app.page.width()));
    middle(left + pw + m, top, right - left - pw - m, bottom - top);
  } else if (app.layout == LAY_MAC || app.layout == LAY_NEO) {
    int rw = app.layout == LAY_NEO ? px(280) : px(320), sw = px(270);
    app.settings.place(left, top, sw, bottom - top);
    app.settings.show(settings_specs(app.settings.width()));
    middle(left + sw + m, top, right - left - sw - rw - 2 * m, bottom - top);
    results_at(right - rw, top, rw, bottom - top);
  } else if (app.layout == LAY_BALLOT) {
    int sw = px(300), under = std::min(px(260), (bottom - top) * 2 / 5);
    app.settings.place(right - sw, top, sw, bottom - top);
    app.settings.show(settings_specs(app.settings.width()));
    middle(left, top, right - left - sw - m, bottom - top - under - m);
    results_at(left, bottom - under, right - left - sw - m, under);
  } else {
    app.settings.place(0, 0, 0, 0);
    app.settings.show({});
    int rw = px(330), under = 0;
    if (app.layout == LAY_COMMAND && app.card.is_object()) { // no column of controls here: the card tops the results
      under = std::min(rw * 29 / 52 + px(62), (bottom - top) / 2);
      std::vector<Spec> specs;
      Column col{ specs, px(4), px(4), rw - px(10) - GetSystemMetrics(SM_CXVSCROLL) };
      weekly_card(col);
      app.settings.place(right - rw, top, rw, under);
      app.settings.show(specs);
    }
    middle(left, top, right - left - rw - m, bottom - top);
    results_at(right - rw, top + under, rw, bottom - top - under);
  }
}

// ── the toolbar and the other things named by the language ──
static void name_things() {
  app.words.clear();
  while (SendMessageW(app.bar, TB_DELETEBUTTON, 0, 0)) {}
  const struct { int id; const char *key; } buttons[] = { { ID_SCREENS, "menu.title" }, { ID_AGAIN, "mac.resimulate" }, { ID_UNDO, "foot.undo" },
                                                          { ID_RESET, "tty.reset" }, { ID_COPY, "mac.copyCode" }, { ID_PASTE, "mac.pasteCode" } };
  for (auto &d : buttons) {
    std::wstring text = wtr(d.key);
    TBBUTTON b = {};
    b.iBitmap = d.id - ID_SCREENS; // the icons are in the buttons' order
    b.idCommand = d.id;
    b.fsState = TBSTATE_ENABLED;
    b.fsStyle = BTNS_AUTOSIZE | BTNS_SHOWTEXT | (d.id == ID_SCREENS ? BTNS_WHOLEDROPDOWN : BTNS_BUTTON);
    b.iString = (INT_PTR)text.c_str();
    SendMessageW(app.bar, TB_ADDBUTTONSW, 1, (LPARAM)&b);
  }
  TabCtrl_DeleteAllItems(app.tabs);
  json ballot = app.ea.get("ballot");
  for (size_t i = 0; i < ballot.size(); i++) {
    std::wstring caption = wide(str(ballot[i], "caption"));
    TCITEMW t = {};
    t.mask = TCIF_TEXT;
    t.pszText = &caption[0];
    SendMessageW(app.tabs, TCM_INSERTITEMW, i, (LPARAM)&t);
  }
  for (int i = 0; i < TOOLS; i++) SetWindowTextW(app.tools[i], wtr(TOOL_KEY[i]).c_str());
  SetWindowTextW(app.zoomIn, L"+");
  SetWindowTextW(app.zoomOut, L"−");
  SetWindowTextW(app.zoomFit, L"⤢");
}
static bool read_prefs() {
  std::string now = app.ea.call("prefs");
  if (now == app.prefs) return false;
  app.prefs = now;
  json p = json::parse(now, nullptr, false);
  app.layout = LAY_MAC;
  for (int i = 0; i < LAYS; i++)
    if (str(p, "layout") == LAY_ID[i]) app.layout = i;
  app.map.globe = str(p, "mapView") == "globe";
  app.map.otherLand = !p.contains("otherLand") || yes(p, "otherLand");
  app.map.seeThrough = yes(p, "clearMap");
  return true;
}

static std::wstring folder();
// kind: 1 a first start (and Preferences), 2 the first since an update
static void play_intro(int kind, bool asked) {
  if (!kind) return;
  BOOL motion = TRUE;
  SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &motion, 0);
  if (intro::start(app.window, folder(), app.ea.get("intro"), kind == 2, !motion && !asked, font_of(FONT_PLAIN), [](bool) {
    app.map.renew(); // Direct2D can stop showing what it draws once covered
  }))
    app.ea.call("introSeen"); // shown: quitting halfway must not bring it back
}
// the card, without the time to ask again; true if it changed. It asks the server itself: look again until it has
// its answer, then now and then
static bool look_at_weekly() {
  json now = app.ea.get("weeklyCard");
  if (!now.is_object()) return false;
  const int again = (int)num(now, "tick");
  now.erase("tick");
  if (again) SetTimer(app.window, 3, again, nullptr);
  if (now == app.card) return false;
  app.card = now;
  return true;
}
static void refresh() {
  app.pending = false;
  if (read_prefs()) name_things();
  // asking for no page lets the engine drop whatever was showing
  json page = app.ea.get("page", { app.pageId });
  if (!page.is_object()) app.pageId.clear();
  app.pageNow = page;
  if (app.shownPage != app.pageId) {
    app.page.show({});
    app.page.top();
    app.shownPage = app.pageId;
  }
  app.painting = !app.pageId.empty() && page.contains("paint");
  int tick = app.pageId.empty() ? 0 : (int)num(page, "tick");
  if (tick) SetTimer(app.window, 1, tick, nullptr);
  else KillTimer(app.window, 1);
  app.ballot = app.ea.get("ballot");
  look_at_weekly();
  load_results();
  SendMessageW(app.bar, TB_ENABLEBUTTON, ID_UNDO, yes(app.ea.get("state"), "canUndo"));
  if (app.layout == LAY_COMMAND) {
    json items = list(app.ea.get("page", { "command" }), "items");
    std::string log = items.empty() ? "" : str(items[0], "text"), windows;
    for (char ch : log) {
      if (ch == '\n') windows += '\r';
      windows += ch;
    }
    if (windows != app.shownCommand) {
      app.shownCommand = windows;
      SetWindowTextW(app.log, wide(windows).c_str());
      SendMessageW(app.log, EM_LINESCROLL, 0, 100000);
    }
    if (!app.pageId.empty()) app.ea.call("page", { app.pageId });
  }
  arrange();
  app.map.load(app.painting); // once its window has its size
  intro::fit();
}

static void pref(const char *key, const json &value) {
  app.ea.call("pageAct", { json({ { "type", "ui.pref" }, { "key", key }, { "value", value } }).dump() });
  later();
}
static void tool(int i) {
  MapView &m = app.map;
  switch (i) {
  case TOOL_FLAT: pref("mapView", "flat"); return;
  case TOOL_GLOBE: pref("mapView", "globe"); return;
  case TOOL_OTHER: pref("otherLand", !m.otherLand); return;
  case TOOL_CLEAR: pref("clearMap", !m.seeThrough); return;
  case TOOL_ADD: m.adding = !m.adding; break;
  case TOOL_SELECT:
    m.selecting = !m.selecting;
    if (m.selecting) SetFocus(m.window);
    break;
  case TOOL_CITIES: m.cities = !m.cities; break;
  case TOOL_TOWNS: m.towns = !m.towns; break;
  case TOOL_ROADS: m.roads = !m.roads; break;
  }
  later();
}

static void screens_menu(const RECT &at) {
  json menu = app.ea.get("menu");
  HMENU m = CreatePopupMenu();
  std::vector<std::string> ids;
  for (auto &e : menu) {
    if (str(e, "id") == "settings") AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(m, MF_STRING, ID_SCREEN + ids.size(), wide(str(e, "label")).c_str());
    ids.push_back(str(e, "id"));
  }
  AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
  AppendMenuW(m, MF_STRING, ID_OPEN, wtr("file.open").c_str());
  AppendMenuW(m, MF_STRING, ID_SAVE, wtr("file.save").c_str());
  int got = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, at.left, at.bottom, 0, app.window, nullptr);
  DestroyMenu(m);
  if (got == ID_OPEN || got == ID_SAVE) command(got);
  else if (got >= ID_SCREEN && got - ID_SCREEN < (int)ids.size()) open_page(ids[got - ID_SCREEN]);
}

static void toolbar_menu() {
  RECT r;
  SendMessageW(app.bar, TB_GETRECT, ID_SCREENS, (LPARAM)&r);
  MapWindowPoints(app.bar, nullptr, (POINT *)&r, 2);
  screens_menu(r);
}
// ── scenario files (.elabs): host.js reads and writes them ──
static void open_file(const std::wstring &path) {
  std::string why = app.ea.call("openFile", { narrow(path) });
  if (!why.empty()) MessageBoxW(app.window, wtr(why.c_str()).c_str(), L"elabs", MB_OK | MB_ICONWARNING);
  app.open.clear();
  later();
}
static bool file_dialog(wchar_t *path, bool saving) {
  OPENFILENAMEW f = {};
  f.lStructSize = sizeof f;
  f.hwndOwner = app.window;
  f.lpstrFilter = L"elabs (*.elabs)\0*.elabs\0*.*\0*.*\0";
  f.lpstrFile = path, f.nMaxFile = MAX_PATH;
  f.lpstrDefExt = L"elabs";
  f.Flags = OFN_NOCHANGEDIR | (saving ? OFN_OVERWRITEPROMPT : OFN_FILEMUSTEXIST);
  return (saving ? GetSaveFileNameW(&f) : GetOpenFileNameW(&f)) != 0;
}
static void save_file() {
  wchar_t path[MAX_PATH];
  SYSTEMTIME now;
  GetLocalTime(&now);
  wsprintfW(path, L"elabs %04d-%02d-%02d %02d%02d.elabs", now.wYear, now.wMonth, now.wDay, now.wHour, now.wMinute);
  if (!file_dialog(path, true)) return;
  if (!app.ea.call("saveFile", { narrow(path) }).empty()) MessageBoxW(app.window, wtr("file.saveFail").c_str(), L"elabs", MB_OK | MB_ICONWARNING);
}
static void ask_file() {
  wchar_t path[MAX_PATH] = L"";
  if (file_dialog(path, false)) open_file(path);
}
static void command(int id) {
  switch (id) {
  case ID_SCREENS: toolbar_menu(); break;
  case ID_AGAIN: act("resimulate"); break;
  case ID_UNDO: act("undo"); break;
  case ID_RESET: act("reset"); break;
  case ID_COPY: clipboard(app.ea.call("shareCode")); break;
  case ID_SAVE: save_file(); break;
  case ID_OPEN: ask_file(); break;
  case ID_PASTE:
    if (app.ea.call("loadCode", { pasted() }) != "true") MessageBoxW(app.window, wtr("mac.badCode").c_str(), L"elabs", MB_OK | MB_ICONWARNING);
    later();
    break;
  }
}

static LRESULT CALLBACK proc(HWND window, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
  case WM_REFRESH: refresh(); return 0;
  case WM_UPDATE:
    if (intro::view()) SetTimer(window, 77, 500, nullptr), app.release = l; // after the film
    else update::offer(window, app.ea, folder(), l);
    return 0;
  case WM_SIZE:
    if (app.results.is_object() && w != SIZE_MINIMIZED) arrange();
    if (w != SIZE_MINIMIZED) intro::fit();
    return 0;
  case WM_GETMINMAXINFO: ((MINMAXINFO *)l)->ptMinTrackSize = { px(900), px(560) }; return 0;
  case WM_COMMAND:
    if ((HWND)l == app.zoomIn) app.map.zoom(1.6f);
    else if ((HWND)l == app.zoomOut) app.map.zoom(1 / 1.6f);
    else if ((HWND)l == app.zoomFit) app.map.zoom(0);
    else if (l && std::find(app.tools, app.tools + TOOLS, (HWND)l) != app.tools + TOOLS) {
      if (HIWORD(w) == BN_CLICKED) tool((int)(std::find(app.tools, app.tools + TOOLS, (HWND)l) - app.tools));
    } else command(LOWORD(w));
    return 0;
  case WM_NOTIFY: {
    auto *n = (NMHDR *)l;
    if (n->hwndFrom == app.bar && n->code == TBN_DROPDOWN) {
      toolbar_menu();
      return TBDDRET_DEFAULT;
    }
    if (n->hwndFrom == app.tabs && n->code == TCN_SELCHANGE) {
      app.tab = TabCtrl_GetCurSel(app.tabs);
      arrange();
    }
    if (n->hwndFrom == app.list && (n->code == NM_CLICK || n->code == NM_RETURN)) {
      int i = ListView_GetNextItem(app.list, -1, LVNI_SELECTED);
      if (i >= 0 && i < (int)app.rows.size() && !app.rows[i].place.empty()) {
        app.open = app.rows[i].place;
        later();
      }
    }
    return 0;
  }
  case WM_CTLCOLORSTATIC: // the read-only log
    SetBkColor((HDC)w, GetSysColor(COLOR_WINDOW));
    return (LRESULT)GetSysColorBrush(COLOR_WINDOW);
  case WM_TIMER:
    if (w == 77) {
      if (!intro::view()) {
        KillTimer(window, 77);
        update::offer(window, app.ea, folder(), app.release);
      }
      return 0;
    }
    if (w == 3) {
      KillTimer(window, 3);
      if (look_at_weekly()) later();
      return 0;
    }
    app.ea.call("pageAct", { json{ { "type", "ui.tick" } }.dump() });
    refresh();
    return 0;
  case WM_DROPFILES: {
    wchar_t path[MAX_PATH] = L"";
    UINT n = DragQueryFileW((HDROP)w, 0, path, MAX_PATH);
    DragFinish((HDROP)w);
    if (n > 6 && _wcsicmp(path + n - 6, L".elabs") == 0) open_file(path);
    return 0;
  }
  case WM_CLOSE: // closed while the film played: it will play next time
    intro::abandon();
    break;
  case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

// the command line's keys: Enter sends, Tab completes, ↑ and ↓ recall
static bool command_key(WPARAM key) {
  if (key != VK_RETURN && key != VK_TAB && key != VK_UP && key != VK_DOWN) return false;
  std::wstring text(GetWindowTextLengthW(app.entry) + 1, 0);
  text.resize(GetWindowTextW(app.entry, &text[0], (int)text.size()));
  if (key == VK_RETURN) {
    SetWindowTextW(app.entry, L"");
    send(json{ { "action", "ui.command" } }, narrow(text));
    return true;
  }
  json a = key == VK_TAB ? json{ { "type", "ui.complete" }, { "value", narrow(text) } } : json{ { "type", "ui.recall" }, { "value", key == VK_UP ? -1 : 1 } };
  json out = app.ea.get("pageAct", { a.dump() });
  if (out.contains("text")) {
    std::wstring now = wide(str(out, "text"));
    SetWindowTextW(app.entry, now.c_str());
    SendMessageW(app.entry, EM_SETSEL, now.size(), now.size());
  }
  return true;
}

static std::wstring folder() {
  wchar_t path[MAX_PATH];
  GetModuleFileNameW(nullptr, path, MAX_PATH);
  std::wstring s = path;
  return s.substr(0, s.find_last_of(L'\\'));
}
static std::string argument(const std::vector<std::wstring> &args, const wchar_t *name) {
  for (size_t i = 0; i + 1 < args.size(); i++)
    if (args[i] == name) return narrow(args[i + 1]);
  return "";
}
static HWND child(const wchar_t *type, DWORD style, DWORD ex = 0, HWND parent = nullptr) {
  HWND h = CreateWindowExW(ex, type, L"", WS_CHILD | WS_CLIPSIBLINGS | style, 0, 0, 0, 0, parent ? parent : app.window, nullptr, GetModuleHandleW(nullptr), nullptr);
  SendMessageW(h, WM_SETFONT, (WPARAM)font_of(FONT_PLAIN), FALSE);
  return h;
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int shown) {
  SetProcessDPIAware();
  app.windows = windows_version();
  CoInitialize(nullptr);
  INITCOMMONCONTROLSEX classes = { sizeof classes, ICC_STANDARD_CLASSES | ICC_BAR_CLASSES | ICC_LISTVIEW_CLASSES | ICC_TAB_CLASSES };
  InitCommonControlsEx(&classes);
  int argc = 0;
  wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  std::vector<std::wstring> args(argv + 1, argv + argc);

  wchar_t lang[16] = L"en";
  GetLocaleInfoW(LOCALE_USER_DEFAULT, LOCALE_SISO639LANGNAME, lang, 16);
  if (!app.ea.start(folder(), narrow(lang))) {
    std::wstring why = L"The engine didn't start: " + wide(app.ea.error.empty() ? "node.exe is missing" : app.ea.error);
    MessageBoxW(nullptr, why.c_str(), L"elabs", MB_ICONERROR);
    return 1;
  }
  // for scripts and tests: --set action=value, --page screen, --layout id
  std::string set = argument(args, L"--set"), layout = argument(args, L"--layout");
  if (set.find('=') != std::string::npos) app.ea.call("act", { json({ { "type", set.substr(0, set.find('=')) }, { "value", set.substr(set.find('=') + 1) } }).dump() });
  if (!layout.empty()) app.ea.call("pageAct", { json({ { "type", "ui.pref" }, { "key", "layout" }, { "value", layout } }).dump() });
  app.pageId = argument(args, L"--page");
  // a scenario file named on its own: opened on top of what was kept
  for (size_t i = 0; i < args.size(); i++)
    if (args[i].size() > 6 && _wcsicmp(args[i].c_str() + args[i].size() - 6, L".elabs") == 0) app.ea.call("openFile", { narrow(args[i]) });
  if (yes(app.ea.get("prefs"), "rtl")) SetProcessDefaultLayout(LAYOUT_RTL);

  HDC screen = GetDC(nullptr);
  make_fonts(GetDeviceCaps(screen, LOGPIXELSX));
  ReleaseDC(nullptr, screen);

  WNDCLASSW c = {};
  c.lpfnWndProc = proc;
  c.hInstance = instance;
  c.hCursor = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW);
  c.hbrBackground = GetSysColorBrush(COLOR_WINDOW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
  c.lpszClassName = L"ElectoralAbomination";
  RegisterClassW(&c);
  app.window = CreateWindowExW(WS_EX_CONTROLPARENT, c.lpszClassName, L"elabs", WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
                               CW_USEDEFAULT, CW_USEDEFAULT, px(1280), px(800), nullptr, nullptr, instance, nullptr);
  app.bar = child(TOOLBARCLASSNAMEW, WS_VISIBLE | TBSTYLE_FLAT | TBSTYLE_LIST | TBSTYLE_TOOLTIPS);
  SendMessageW(app.bar, TB_BUTTONSTRUCTSIZE, sizeof(TBBUTTON), 0);
  SendMessageW(app.bar, TB_SETEXTENDEDSTYLE, 0, TBSTYLE_EX_MIXEDBUTTONS);
  SendMessageW(app.bar, TB_SETIMAGELIST, 0, (LPARAM)toolbar_icons(app.windows, px(16), instance));
  app.tabs = child(WC_TABCONTROLW, WS_TABSTOP);
  for (Panel *p : { &app.settings, &app.page, &app.strip, &app.head, &app.over }) p->create(app.window);
  app.ribbon.create(app.window);
  app.ribbon.resized = [] { // what it uncovers, or covers, is painted afresh
    later();
    RedrawWindow(app.window, nullptr, nullptr, RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN);
  };
  app.list = child(WC_LISTVIEWW, WS_TABSTOP | LVS_REPORT | LVS_NOCOLUMNHEADER | LVS_SINGLESEL | LVS_SHAREIMAGELISTS);
  ListView_SetExtendedListViewStyle(app.list, LVS_EX_FULLROWSELECT | LVS_EX_DOUBLEBUFFER);
  SetWindowTheme(app.list, L"Explorer", nullptr);
  app.swatches = ImageList_Create(px(20), px(20), ILC_COLOR32, 16, 16);
  ListView_SetImageList(app.list, app.swatches, LVSIL_SMALL);
  for (int i = 0; i < 3; i++) {
    LVCOLUMNW col = {};
    col.mask = LVCF_FMT | LVCF_WIDTH;
    col.fmt = i ? LVCFMT_RIGHT : LVCFMT_LEFT;
    col.cx = 50;
    SendMessageW(app.list, LVM_INSERTCOLUMNW, i, (LPARAM)&col);
  }
  app.map.create(app.window, &app.ea);
  app.map.picked = [](const std::string &place_) {
    app.open = place_;
    later();
  };
  app.map.painted = [] { later(); };
  app.map.add = [](const std::string &id, bool whole) {
    app.ea.call("act", { json({ { "type", "addLand" }, { "value", id }, { "whole", whole } }).dump() });
    later();
  };
  app.map.stopped = [] {
    app.map.selecting = false;
    later();
  };
  for (int i = 0; i < TOOLS; i++) app.tools[i] = child(L"BUTTON", WS_TABSTOP | BS_AUTOCHECKBOX | BS_PUSHLIKE);
  app.zoomIn = child(L"BUTTON", BS_PUSHBUTTON, 0, app.map.window);
  app.zoomOut = child(L"BUTTON", BS_PUSHBUTTON, 0, app.map.window);
  app.zoomFit = child(L"BUTTON", BS_PUSHBUTTON, 0, app.map.window);
  app.log = child(L"EDIT", ES_MULTILINE | ES_READONLY | WS_VSCROLL, WS_EX_CLIENTEDGE);
  app.entry = child(L"EDIT", WS_TABSTOP | ES_AUTOHSCROLL, WS_EX_CLIENTEDGE);

  refresh();
  DragAcceptFiles(app.window, TRUE);
  ShowWindow(app.window, shown);
  update::look(app.window, WM_UPDATE, folder());
  if (set.empty() && layout.empty() && app.pageId.empty()) play_intro(atoi(app.ea.call("introDue").c_str()), false);

  MSG msg;
  while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
    // the wheel scrolls what's under it, and never changes a list or slider on the way past
    if (msg.message == WM_MOUSEWHEEL) {
      POINT p = { GET_X_LPARAM(msg.lParam), GET_Y_LPARAM(msg.lParam) };
      HWND under = WindowFromPoint(p);
      wchar_t type[32] = L"";
      if (under) GetClassNameW(GetParent(under), type, 32);
      if (!wcscmp(type, L"ElectoralPanel")) msg.hwnd = GetParent(under);
      else if (under && GetAncestor(under, GA_ROOT) == app.window) msg.hwnd = under;
    }
    if (HWND film = intro::view()) { // nothing behind the film hears the keyboard
      if (msg.message == WM_KEYDOWN && msg.wParam == VK_ESCAPE) {
        intro::skip();
        continue;
      }
      if (msg.message >= WM_KEYFIRST && msg.message <= WM_KEYLAST) {
        if (!IsChild(film, msg.hwnd)) SetFocus(GetDlgItem(film, 103));
        else if (IsDialogMessageW(film, &msg)) continue;
      }
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
      continue;
    }
    if (msg.message == WM_KEYDOWN && msg.hwnd == app.entry && command_key(msg.wParam)) continue;
    if (msg.message == WM_KEYDOWN && (GetKeyState(VK_CONTROL) & 0x8000) && (msg.wParam == 'Z' || msg.wParam == 'R')) {
      wchar_t type[16] = L"";
      GetClassNameW(msg.hwnd, type, 16);
      if (wcscmp(type, L"Edit")) {
        command(msg.wParam == 'Z' ? ID_UNDO : ID_AGAIN);
        continue;
      }
    }
    if (IsDialogMessageW(app.window, &msg)) continue;
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }
  app.ea.stop();
  return 0;
}
