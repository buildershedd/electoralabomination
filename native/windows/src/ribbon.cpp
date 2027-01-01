#include "ribbon.h"
#include "panel.h"
#include <commctrl.h>
#include <windowsx.h>
#include <algorithm>

// (at 96 dpi)
static const int TABS = 36, CARD = 98, FOOT = 8, ROW = 23;
static const COLORREF BACK = RGB(243, 243, 243), CARD_FILL = RGB(255, 255, 255), EDGE = RGB(224, 224, 224), LINE = RGB(225, 223, 221),
                      INK = RGB(36, 36, 36), DIM = RGB(97, 97, 97), FAINT = RGB(163, 161, 160), HOVER = RGB(235, 235, 235), DOWN = RGB(220, 220, 220),
                      ON = RGB(207, 228, 250), ON_EDGE = RGB(160, 196, 236), BOX = RGB(200, 198, 196), ACCENT = RGB(24, 90, 189), ACCENT_HOT = RGB(19, 76, 162);

struct Ribbon::Item {
  enum Where { ITEM, TAB, FILE_TAB, SHARE, OPEN, CHEVRON } where = ITEM;
  HWND h = nullptr;
  int group = 0, index = 0;
  RECT at = {};
};

static HFONT small_font, bold_font, icon_font, icon_big, icon_tiny;
static void fonts() {
  if (small_font) return;
  LOGFONTW f = {};
  GetObjectW(font_of(FONT_PLAIN), sizeof f, &f);
  LOGFONTW s = f;
  s.lfHeight = -px(12);
  small_font = CreateFontIndirectW(&s);
  LOGFONTW b = f;
  b.lfWeight = FW_SEMIBOLD;
  bold_font = CreateFontIndirectW(&b);
  auto icons = [](int size) {
    return CreateFontW(-px(size), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe Fluent Icons");
  };
  icon_font = icons(16), icon_big = icons(26), icon_tiny = icons(10);
}

static void round_rect(HDC dc, RECT r, int radius, COLORREF fill, COLORREF edge) {
  HBRUSH b = CreateSolidBrush(fill);
  HPEN p = CreatePen(PS_SOLID, 1, edge);
  HGDIOBJ ob = SelectObject(dc, b), op = SelectObject(dc, p);
  RoundRect(dc, r.left, r.top, r.right, r.bottom, radius, radius);
  SelectObject(dc, ob);
  SelectObject(dc, op);
  DeleteObject(b);
  DeleteObject(p);
}
static void box(HDC dc, int x, int y, int w, int h, COLORREF fill) {
  RECT r = { x, y, x + w, y + h };
  HBRUSH b = CreateSolidBrush(fill);
  FillRect(dc, &r, b);
  DeleteObject(b);
}
static void say(HDC dc, const std::wstring &text, RECT r, HFONT font, COLORREF ink, UINT flags) {
  HGDIOBJ old = SelectObject(dc, font);
  SetTextColor(dc, ink);
  SetBkMode(dc, TRANSPARENT);
  DrawTextW(dc, text.c_str(), -1, &r, DT_NOPREFIX | DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS | flags);
  SelectObject(dc, old);
}
static void glyph(HDC dc, wchar_t g, RECT r, HFONT font, COLORREF ink) {
  if (g) say(dc, std::wstring(1, g), r, font, ink, DT_CENTER | DT_NOCLIP);
}
static int width_in(const std::wstring &text, HFONT font) {
  HDC dc = GetDC(nullptr);
  HGDIOBJ old = SelectObject(dc, font);
  SIZE s = {};
  GetTextExtentPoint32W(dc, text.c_str(), (int)text.size(), &s);
  SelectObject(dc, old);
  ReleaseDC(nullptr, dc);
  return s.cx;
}

static const RibItem *item_of(const Ribbon &r, const Ribbon::Item &i) {
  if (i.where == Ribbon::Item::SHARE) return &r.spec.share;
  if (i.where == Ribbon::Item::OPEN) return &r.spec.open;
  if (i.where != Ribbon::Item::ITEM || i.group >= (int)r.spec.groups.size() || i.index >= (int)r.spec.groups[i.group].items.size()) return nullptr;
  return &r.spec.groups[i.group].items[i.index];
}

// one control, painted
static void draw(Ribbon &r, Ribbon::Item &i, NMCUSTOMDRAW *d) {
  HDC dc = d->hdc;
  RECT c;
  GetClientRect(i.h, &c);
  int w = c.right, h = c.bottom;
  bool hot = d->uItemState & CDIS_HOT, down = d->uItemState & CDIS_SELECTED, off = d->uItemState & CDIS_DISABLED;
  bool focus = (d->uItemState & CDIS_FOCUS) && !(SendMessageW(i.h, WM_QUERYUISTATE, 0, 0) & UISF_HIDEFOCUS);
  bool top = i.where == Ribbon::Item::TAB || i.where == Ribbon::Item::FILE_TAB || i.where == Ribbon::Item::SHARE || i.where == Ribbon::Item::OPEN;
  COLORREF under = top ? BACK : CARD_FILL, ink = off ? FAINT : INK;
  box(dc, 0, 0, w, h, under);
  const RibItem *it = item_of(r, i);
  if (i.where == Ribbon::Item::TAB || i.where == Ribbon::Item::FILE_TAB) {
    bool chosen = i.where == Ribbon::Item::TAB && i.index == r.spec.tab && !r.collapsed;
    const std::wstring &text = i.where == Ribbon::Item::TAB ? r.spec.tabs[i.index] : r.spec.file;
    say(dc, text, c, chosen ? bold_font : font_of(FONT_PLAIN), INK, DT_CENTER);
    if (chosen || hot) {
      int lw = std::min(w - px(16), width_in(text, bold_font));
      RECT line = { (w - lw) / 2, h - px(4), (w + lw) / 2, h - px(1) };
      round_rect(dc, line, px(3), chosen ? ACCENT : BOX, chosen ? ACCENT : BOX);
    }
  } else if (i.where == Ribbon::Item::CHEVRON) {
    if (hot || down) round_rect(dc, c, px(8), down ? DOWN : HOVER, down ? DOWN : HOVER);
    glyph(dc, r.collapsed ? 0xE70D : 0xE70E, c, icon_tiny, DIM);
  } else if (!it) {
    return;
  } else if (i.where == Ribbon::Item::SHARE || i.where == Ribbon::Item::OPEN) {
    bool share = i.where == Ribbon::Item::SHARE;
    COLORREF fill = share ? (hot || down ? ACCENT_HOT : ACCENT) : down ? DOWN : hot ? HOVER : CARD_FILL;
    round_rect(dc, c, px(8), fill, share ? fill : BOX);
    COLORREF text = share ? RGB(255, 255, 255) : INK;
    RECT g = { px(8), 0, px(24), h }, t = { px(28), 0, w - px(8), h };
    glyph(dc, it->glyph, g, icon_font, text);
    say(dc, it->text, t, font_of(FONT_PLAIN), text, DT_LEFT);
  } else {
    COLORREF fill = down ? DOWN : it->on ? ON : hot && !off ? HOVER : CARD_FILL;
    if (it->kind == RibItem::DROP) {
      RECT b = { 0, px(1), w, h - px(1) };
      round_rect(dc, b, px(8), hot || down ? HOVER : CARD_FILL, BOX);
      RECT t = { px(8), 0, w - px(22), h }, a = { w - px(22), 0, w - px(4), h };
      say(dc, it->chosen >= 0 && it->chosen < (int)it->items.size() ? it->items[it->chosen] : it->text, t, font_of(FONT_PLAIN), ink, DT_LEFT);
      glyph(dc, 0xE70D, a, icon_tiny, DIM);
    } else {
      if (fill != CARD_FILL) round_rect(dc, c, px(8), fill, it->on ? ON_EDGE : fill);
      if (it->kind == RibItem::PHOTO) {
        HDC from = CreateCompatibleDC(dc);
        HGDIOBJ old = SelectObject(from, it->picture);
        BitBlt(dc, (w - it->picture_w) / 2, (h - it->picture_h) / 2, it->picture_w, it->picture_h, from, 0, 0, SRCCOPY);
        SelectObject(from, old);
        DeleteDC(from);
      } else if (it->kind == RibItem::BIG) {
        RECT g = { 0, px(8), w, px(42) }, t = { px(2), px(44), w - px(2), h - px(4) };
        glyph(dc, it->glyph, g, icon_big, off ? FAINT : ACCENT);
        say(dc, it->text, t, font_of(FONT_PLAIN), ink, DT_CENTER);
      } else {
        RECT g = { px(4), 0, px(22), h }, t = { it->glyph ? px(26) : px(8), 0, w - px(4), h };
        glyph(dc, it->glyph, g, icon_font, off ? FAINT : ACCENT);
        say(dc, it->text, t, font_of(FONT_PLAIN), ink, DT_LEFT);
      }
    }
  }
  if (focus) {
    RECT f = c;
    InflateRect(&f, -px(2), -px(2));
    SetTextColor(dc, INK);
    SetBkColor(dc, under);
    DrawFocusRect(dc, &f);
  }
}

static int group_width(const RibGroup &g, std::vector<RECT> &at) {
  at.clear();
  int x = px(6), column = 0, rows = 0, y0 = px(5);
  auto close = [&] {
    if (rows) x += column + px(2);
    column = 0, rows = 0;
  };
  for (auto &it : g.items) {
    if (it.kind == RibItem::BIG || it.kind == RibItem::PHOTO) {
      close();
      int w = it.kind == RibItem::PHOTO ? it.picture_w + px(6) : std::max(px(56), width_in(it.text, font_of(FONT_PLAIN)) + px(14));
      at.push_back({ x, y0, x + w, y0 + px(ROW * 3) });
      x += w + px(2);
      continue;
    }
    if (rows == 3) close();
    int w, h = px(ROW);
    if (it.kind == RibItem::DROP) {
      int widest = 0;
      for (auto &s : it.items) widest = std::max(widest, width_in(s, font_of(FONT_PLAIN)));
      w = std::max(px(130), std::min(px(230), widest + px(34)));
    } else if (it.kind == RibItem::SLIDER) {
      w = px(190);
    } else w = width_in(it.text, font_of(FONT_PLAIN)) + (it.glyph ? px(34) : px(18));
    // a slider has its name over it
    if (it.kind == RibItem::SLIDER) {
      if (rows > 1) close();
      rows++;
    }
    at.push_back({ x, y0 + rows * px(ROW), x + w, y0 + rows * px(ROW) + h });
    column = std::max(column, w);
    rows++;
  }
  // a column's controls are as wide as its widest
  close();
  for (size_t i = 0; i < at.size(); i++)
    if (g.items[i].kind != RibItem::BIG && g.items[i].kind != RibItem::PHOTO && g.items[i].kind != RibItem::SLIDER) {
      int wide = 0;
      for (size_t j = 0; j < at.size(); j++)
        if (at[j].left == at[i].left) wide = std::max(wide, (int)(at[j].right - at[j].left));
      at[i].right = at[i].left + wide;
    }
  int width = std::max((int)x + px(4), width_in(g.caption, small_font) + px(20));
  int shift = (width - x - px(4)) / 2; // controls sit in the middle of a group whose name is wider
  for (auto &a : at) OffsetRect(&a, shift, 0);
  return width;
}

static void paint(Ribbon &r, HDC dc) {
  RECT c;
  GetClientRect(r.window, &c);
  box(dc, 0, 0, c.right, c.bottom, BACK);
  if (r.collapsed) return;
  RECT card = { px(8), px(TABS), c.right - px(8), px(TABS + CARD) };
  RECT shade = card;
  OffsetRect(&shade, 0, px(1));
  round_rect(dc, shade, px(14), RGB(230, 230, 230), RGB(230, 230, 230));
  round_rect(dc, card, px(14), CARD_FILL, EDGE);
  int x = card.left;
  std::vector<RECT> at;
  for (size_t g = 0; g < r.spec.groups.size(); g++) {
    const RibGroup &group = r.spec.groups[g];
    int w = group_width(group, at);
    RECT name = { x, card.bottom - px(21), x + w, card.bottom - px(3) };
    say(dc, group.caption, name, small_font, DIM, DT_CENTER);
    // a slider's name and figure
    for (size_t i = 0; i < at.size(); i++) {
      const RibItem &it = group.items[i];
      if (it.kind != RibItem::SLIDER) continue;
      RECT label = { x + at[i].left, card.top + at[i].top - px(ROW), x + at[i].right, card.top + at[i].top };
      say(dc, it.name, label, small_font, DIM, DT_LEFT);
      say(dc, it.value, label, small_font, INK, DT_RIGHT);
    }
    x += w;
    box(dc, x, card.top + px(8), 1, px(CARD - 16), LINE);
  }
}

static void press(Ribbon &r, HWND h) {
  for (auto &i : *r.items) {
    if (i.h != h) continue;
    if (i.where == Ribbon::Item::TAB) {
      // the open tab puts the ribbon away, and any tab brings it back
      if (i.index == r.spec.tab && !r.collapsed) r.collapsed = true;
      else r.collapsed = false;
      auto choose = r.spec.choose;
      int index = i.index;
      if (choose) choose(index);
      if (r.resized) r.resized();
    } else if (i.where == Ribbon::Item::CHEVRON) {
      r.collapsed = !r.collapsed;
      if (r.resized) r.resized();
    } else if (i.where == Ribbon::Item::FILE_TAB) {
      RECT at;
      GetWindowRect(h, &at);
      auto menu = r.spec.menu;
      if (menu) menu(at);
    } else if (const RibItem *it = item_of(r, i)) {
      if (it->kind == RibItem::DROP) {
        RECT at;
        GetWindowRect(h, &at);
        HMENU m = CreatePopupMenu();
        for (size_t k = 0; k < it->items.size(); k++)
          AppendMenuW(m, MF_STRING | ((int)k == it->chosen ? MF_CHECKED : 0), k + 1, it->items[k].c_str());
        auto pick = it->pick;
        bool mirrored = GetWindowLongW(r.window, GWL_EXSTYLE) & WS_EX_LAYOUTRTL;
        int got = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY | (mirrored ? TPM_LAYOUTRTL : 0), mirrored ? at.right : at.left, at.bottom, 0, r.window, nullptr);
        DestroyMenu(m);
        if (got > 0 && pick) pick(got - 1);
      } else {
        auto run = it->press;
        if (run) run();
      }
    }
    return; // (what ran may have changed the list)
  }
}

static LRESULT CALLBACK ribbon_proc(HWND h, UINT message, WPARAM w, LPARAM l) {
  auto *r = (Ribbon *)GetWindowLongPtrW(h, GWLP_USERDATA);
  if (!r) return DefWindowProcW(h, message, w, l);
  switch (message) {
  case WM_PAINT: {
    PAINTSTRUCT p;
    HDC dc = BeginPaint(h, &p);
    paint(*r, dc);
    EndPaint(h, &p);
    return 0;
  }
  case WM_ERASEBKGND: return 1;
  case WM_COMMAND:
    if (HIWORD(w) == BN_CLICKED) press(*r, (HWND)l);
    return 0;
  case WM_NOTIFY: {
    auto *n = (NMHDR *)l;
    if (n->code != NM_CUSTOMDRAW) break;
    for (auto &i : *r->items)
      if (i.h == n->hwndFrom) {
        auto *d = (NMCUSTOMDRAW *)l;
        wchar_t type[16] = L"";
        GetClassNameW(i.h, type, 16);
        if (wcscmp(type, L"Button")) break; // a slider draws itself
        if (d->dwDrawStage == CDDS_PREPAINT) {
          draw(*r, i, d);
          return CDRF_SKIPDEFAULT;
        }
      }
    break;
  }
  case WM_HSCROLL:
    for (auto &i : *r->items)
      if (i.h == (HWND)l) {
        const RibItem *it = item_of(*r, i);
        int at = (int)SendMessageW(i.h, TBM_GETPOS, 0, 0);
        if (it && LOWORD(w) == TB_ENDTRACK && at != it->at && it->pick) {
          auto pick = it->pick;
          pick(at);
        }
        break;
      }
    return 0;
  case WM_CTLCOLORSTATIC:
  case WM_CTLCOLORBTN: return (LRESULT)GetStockObject(WHITE_BRUSH);
  }
  return DefWindowProcW(h, message, w, l);
}

bool Ribbon::create(HWND parent) {
  WNDCLASSW c = {};
  c.lpfnWndProc = ribbon_proc;
  c.hInstance = GetModuleHandleW(nullptr);
  c.hCursor = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW);
  c.lpszClassName = L"ElectoralRibbon";
  RegisterClassW(&c);
  items = new std::vector<Item>();
  window = CreateWindowExW(WS_EX_CONTROLPARENT, c.lpszClassName, L"", WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, 0, 0, parent, nullptr, c.hInstance, nullptr);
  SetWindowLongPtrW(window, GWLP_USERDATA, (LONG_PTR)this);
  return window != nullptr;
}

int Ribbon::height() const { return px(collapsed ? TABS : TABS + CARD + FOOT); }

void Ribbon::show(const RibSpec &next) {
  fonts();
  spec = next;
  if (spec.tab >= (int)spec.tabs.size()) spec.tab = 0;
  std::string now = std::to_string(spec.tabs.size()) + ":" + std::to_string(spec.tab) + (collapsed ? "c" : "");
  for (auto &g : spec.groups) {
    now += "|";
    for (auto &i : g.items) now += std::to_string(i.kind);
  }
  if (now != shape) {
    // the keyboard stays where it was
    int had = -1;
    for (size_t i = 0; i < items->size(); i++)
      if ((*items)[i].h == GetFocus()) had = (int)i;
    for (auto &i : *items) DestroyWindow(i.h);
    items->clear();
    auto add = [this](Item::Where where, int group, int index, const wchar_t *type, DWORD style) {
      Item i;
      i.where = where, i.group = group, i.index = index;
      i.h = CreateWindowExW(0, type, L"", WS_CHILD | WS_VISIBLE | style, 0, 0, 0, 0, window, nullptr, GetModuleHandleW(nullptr), nullptr);
      SendMessageW(i.h, WM_SETFONT, (WPARAM)font_of(FONT_PLAIN), FALSE);
      items->push_back(i);
    };
    add(Item::FILE_TAB, 0, 0, L"BUTTON", WS_TABSTOP | BS_PUSHBUTTON);
    for (size_t t = 0; t < spec.tabs.size(); t++) add(Item::TAB, 0, (int)t, L"BUTTON", WS_TABSTOP | BS_PUSHBUTTON);
    add(Item::OPEN, 0, 0, L"BUTTON", WS_TABSTOP | BS_PUSHBUTTON);
    add(Item::SHARE, 0, 0, L"BUTTON", WS_TABSTOP | BS_PUSHBUTTON);
    if (!collapsed)
      for (size_t g = 0; g < spec.groups.size(); g++)
        for (size_t i = 0; i < spec.groups[g].items.size(); i++) {
          RibItem::Kind k = spec.groups[g].items[i].kind;
          if (k == RibItem::SLIDER) add(Item::ITEM, (int)g, (int)i, TRACKBAR_CLASSW, WS_TABSTOP | TBS_HORZ | TBS_NOTICKS);
          else add(Item::ITEM, (int)g, (int)i, L"BUTTON", WS_TABSTOP | (k == RibItem::TOGGLE ? BS_AUTOCHECKBOX | BS_PUSHLIKE : BS_PUSHBUTTON));
        }
    add(Item::CHEVRON, 0, 0, L"BUTTON", WS_TABSTOP | BS_PUSHBUTTON);
    shape = now;
    if (had >= 0 && had < (int)items->size()) SetFocus((*items)[had].h);
  }
  RECT c;
  GetClientRect(window, &c);
  // the tab row, from each end
  int x = px(12);
  std::vector<int> left(spec.groups.size());
  std::vector<std::vector<RECT>> at(spec.groups.size());
  int gx = px(8);
  for (size_t g = 0; g < spec.groups.size(); g++) {
    left[g] = gx;
    gx += group_width(spec.groups[g], at[g]);
  }
  int share_w = width_in(spec.share.text, font_of(FONT_PLAIN)) + px(40), open_w = width_in(spec.open.text, font_of(FONT_PLAIN)) + px(40);
  for (auto &i : *items) {
    std::wstring name;
    RECT to = {};
    const RibItem *it = item_of(*this, i);
    if (i.where == Item::FILE_TAB || i.where == Item::TAB) {
      name = i.where == Item::TAB ? spec.tabs[i.index] : spec.file;
      int w = width_in(name, bold_font) + px(24);
      to = { x, px(3), x + w, px(TABS - 3) };
      x += w;
    } else if (i.where == Item::SHARE) {
      name = spec.share.text;
      to = { c.right - px(12) - share_w, px(5), c.right - px(12), px(TABS - 5) };
    } else if (i.where == Item::OPEN) {
      name = spec.open.text;
      to = { c.right - px(20) - share_w - open_w, px(5), c.right - px(20) - share_w, px(TABS - 5) };
    } else if (i.where == Item::CHEVRON) {
      to = { c.right - px(36), px(TABS + CARD - 24), c.right - px(14), px(TABS + CARD - 4) };
      if (collapsed) to = {};
    } else if (it) {
      name = it->name.empty() ? it->text : it->name;
      if (it->kind == RibItem::DROP && it->chosen >= 0 && it->chosen < (int)it->items.size()) name += L": " + it->items[it->chosen];
      to = at[i.group][i.index];
      OffsetRect(&to, left[i.group], px(TABS));
      EnableWindow(i.h, it->enabled);
      if (it->kind == RibItem::TOGGLE) SendMessageW(i.h, BM_SETCHECK, it->on ? BST_CHECKED : BST_UNCHECKED, 0);
      if (it->kind == RibItem::SLIDER) {
        SendMessageW(i.h, TBM_SETRANGE, TRUE, MAKELPARAM(0, it->steps));
        if (GetCapture() != i.h) SendMessageW(i.h, TBM_SETPOS, TRUE, it->at);
      }
    }
    SetWindowTextW(i.h, name.c_str());
    SetWindowPos(i.h, nullptr, to.left, to.top, to.right - to.left, to.bottom - to.top, SWP_NOZORDER | SWP_NOACTIVATE);
    InvalidateRect(i.h, nullptr, FALSE);
  }
  InvalidateRect(window, nullptr, FALSE);
}
