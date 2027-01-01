#include "panel.h"
#include <commctrl.h>
#include <windowsx.h>
#include <algorithm>

static HFONT fonts[FONTS];
static int dots = 96;
int px(int units) { return MulDiv(units, dots, 96); }

void make_fonts(int dpi) {
  dots = dpi;
  NONCLIENTMETRICSW m = {};
  m.cbSize = sizeof m;
  SystemParametersInfoW(SPI_GETNONCLIENTMETRICS, sizeof m, &m, 0);
  LOGFONTW base = m.lfMessageFont;
  const int size[FONTS] = { 0, 0, 3, 8, 20 };
  for (int i = 0; i < FONTS; i++) {
    LOGFONTW f = base;
    f.lfHeight = base.lfHeight - px(size[i]);
    f.lfWeight = i == FONT_BOLD ? FW_BOLD : base.lfWeight;
    fonts[i] = CreateFontIndirectW(&f);
  }
}
HFONT font_of(int font) { return fonts[font]; }

static SIZE measure(const std::wstring &text, int width, int font, UINT flags) {
  HDC dc = GetDC(nullptr);
  HGDIOBJ old = SelectObject(dc, fonts[font]);
  RECT r = { 0, 0, width, 0 };
  DrawTextW(dc, text.empty() ? L" " : text.c_str(), -1, &r, DT_CALCRECT | DT_NOPREFIX | flags);
  SelectObject(dc, old);
  ReleaseDC(nullptr, dc);
  return { r.right, r.bottom };
}
int text_height(const std::wstring &text, int width, int font) { return (int)measure(text, width, font, DT_WORDBREAK).cy; }
int text_width(const std::wstring &text, int font) { return (int)measure(text, 4000, font, DT_SINGLELINE).cx; }

struct Panel::Control {
  Spec spec;
  HWND h = nullptr, value = nullptr;
  HBRUSH brush = nullptr;
  int from = 0; // a slider's position when it was last shown
  ~Control() {
    if (h) DestroyWindow(h);
    if (brush) DeleteObject(brush);
  }
};

Panel::Panel() = default;
Panel::~Panel() = default;

static std::wstring window_text(HWND h) {
  std::wstring s(GetWindowTextLengthW(h) + 1, 0);
  s.resize(GetWindowTextW(h, &s[0], (int)s.size()));
  return s;
}

// Enter sends a field; so does leaving it, if it was changed
static LRESULT CALLBACK field(HWND h, UINT message, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR data) {
  auto *c = (Panel::Control *)data;
  if (message == WM_GETDLGCODE && l && ((MSG *)l)->wParam == VK_RETURN) return DefSubclassProc(h, message, w, l) | DLGC_WANTMESSAGE;
  if (message == WM_CHAR && w == VK_RETURN) return 0;
  bool enter = message == WM_KEYDOWN && w == VK_RETURN;
  if (enter || message == WM_KILLFOCUS) {
    std::wstring now = window_text(h);
    if (c->spec.enter && (enter || now != c->spec.text)) {
      auto send = c->spec.enter;
      SetWindowTextW(h, c->spec.text.c_str());
      send(now);
    }
    if (enter) return 0;
  }
  return DefSubclassProc(h, message, w, l);
}

static LRESULT CALLBACK panel_proc(HWND window, UINT message, WPARAM w, LPARAM l) {
  auto *panel = (Panel *)GetWindowLongPtrW(window, GWLP_USERDATA);
  auto scroll_to = [&](int at) {
    RECT c;
    GetClientRect(window, &c);
    at = std::max(0, std::min(at, panel->height - (int)c.bottom));
    if (at == panel->scroll) return;
    ScrollWindowEx(window, 0, panel->scroll - at, nullptr, nullptr, nullptr, nullptr, SW_SCROLLCHILDREN | SW_INVALIDATE | SW_ERASE);
    panel->scroll = at;
    SetScrollPos(window, SB_VERT, at, TRUE);
  };
  if (!panel) return DefWindowProcW(window, message, w, l);
  switch (message) {
  case WM_COMMAND: {
    auto *c = l ? (Panel::Control *)GetWindowLongPtrW((HWND)l, GWLP_USERDATA) : nullptr;
    if (!c) break;
    if (c->spec.kind == Spec::BUTTON && HIWORD(w) == BN_CLICKED && c->spec.press) c->spec.press();
    else if (c->spec.kind == Spec::PICTURE && HIWORD(w) == STN_CLICKED && c->spec.press) c->spec.press();
    else if (c->spec.kind == Spec::CHECK && HIWORD(w) == BN_CLICKED && c->spec.toggle) c->spec.toggle(SendMessageW((HWND)l, BM_GETCHECK, 0, 0) == BST_CHECKED);
    else if (c->spec.kind == Spec::COMBO && HIWORD(w) == CBN_SELCHANGE && c->spec.pick) c->spec.pick((int)SendMessageW((HWND)l, CB_GETCURSEL, 0, 0));
    return 0;
  }
  case WM_HSCROLL: {
    auto *c = l ? (Panel::Control *)GetWindowLongPtrW((HWND)l, GWLP_USERDATA) : nullptr;
    if (!c) break;
    int at = (int)SendMessageW((HWND)l, TBM_GETPOS, 0, 0);
    if (LOWORD(w) == TB_ENDTRACK && at != c->from && c->spec.pick) {
      c->from = at;
      c->spec.pick(at);
    }
    return 0;
  }
  case WM_DRAWITEM: {
    auto *d = (DRAWITEMSTRUCT *)l;
    auto *c = (Panel::Control *)GetWindowLongPtrW(d->hwndItem, GWLP_USERDATA);
    if (c && c->brush) FillRect(d->hDC, &d->rcItem, c->brush);
    if (c && c->spec.kind == Spec::PICTURE && c->spec.picture) {
      HDC from = CreateCompatibleDC(d->hDC);
      HGDIOBJ old = SelectObject(from, c->spec.picture);
      BitBlt(d->hDC, 0, 0, c->spec.w, c->spec.h, from, 0, 0, SRCCOPY);
      SelectObject(from, old);
      DeleteDC(from);
    }
    return TRUE;
  }
  case WM_CTLCOLORSTATIC: {
    auto *c = (Panel::Control *)GetWindowLongPtrW((HWND)l, GWLP_USERDATA);
    SetBkColor((HDC)w, GetSysColor(COLOR_WINDOW));
    SetTextColor((HDC)w, GetSysColor(c && c->spec.dim ? COLOR_GRAYTEXT : COLOR_WINDOWTEXT));
    return (LRESULT)GetSysColorBrush(COLOR_WINDOW);
  }
  case WM_ERASEBKGND: {
    RECT r;
    GetClientRect(window, &r);
    FillRect((HDC)w, &r, GetSysColorBrush(COLOR_WINDOW));
    return 1;
  }
  case WM_VSCROLL: {
    SCROLLINFO s = { sizeof s, SIF_ALL };
    GetScrollInfo(window, SB_VERT, &s);
    int to = panel->scroll;
    switch (LOWORD(w)) {
    case SB_LINEUP: to -= px(30); break;
    case SB_LINEDOWN: to += px(30); break;
    case SB_PAGEUP: to -= (int)s.nPage; break;
    case SB_PAGEDOWN: to += (int)s.nPage; break;
    case SB_THUMBTRACK: case SB_THUMBPOSITION: to = s.nTrackPos; break;
    }
    scroll_to(to);
    return 0;
  }
  case WM_MOUSEWHEEL: scroll_to(panel->scroll - GET_WHEEL_DELTA_WPARAM(w) * px(60) / WHEEL_DELTA); return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

bool Panel::create(HWND parent) {
  static bool registered = false;
  WNDCLASSW c = {};
  c.lpfnWndProc = panel_proc;
  c.hInstance = GetModuleHandleW(nullptr);
  c.hCursor = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW);
  c.lpszClassName = L"ElectoralPanel";
  if (!registered) registered = RegisterClassW(&c) != 0;
  // CONTROLPARENT: Tab goes through the controls inside
  window = CreateWindowExW(WS_EX_CONTROLPARENT, c.lpszClassName, L"", WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, 0, 0, parent, nullptr, c.hInstance, nullptr);
  SetWindowLongPtrW(window, GWLP_USERDATA, (LONG_PTR)this);
  return window != nullptr;
}

static void scrollbar(Panel *p) {
  RECT c;
  GetClientRect(p->window, &c);
  SCROLLINFO s = { sizeof s, SIF_RANGE | SIF_PAGE | SIF_POS, 0, std::max(0, p->height - 1), (UINT)c.bottom, p->scroll, 0 };
  SetScrollInfo(p->window, SB_VERT, &s, TRUE);
}

void Panel::place(int x, int y, int w, int h) {
  MoveWindow(window, x, y, w, h, TRUE);
  ShowWindow(window, w > 0 && h > 0 ? SW_SHOW : SW_HIDE);
}
void Panel::top() {
  scroll = 0;
  SetScrollPos(window, SB_VERT, 0, TRUE);
}
int Panel::width() const {
  RECT w;
  GetWindowRect(window, &w);
  return w.right - w.left - GetSystemMetrics(SM_CXVSCROLL);
}

void Panel::show(const std::vector<Spec> &specs) {
  RECT c;
  GetClientRect(window, &c);
  height = 0;
  for (auto &s : specs) height = std::max(height, s.y + s.h + px(8));
  scroll = std::max(0, std::min(scroll, height - (int)c.bottom));
  while (controls.size() > specs.size()) controls.pop_back();
  HWND after = HWND_TOP;
  for (size_t i = 0; i < specs.size(); i++) {
    const Spec &s = specs[i];
    bool made = i >= controls.size() || controls[i]->spec.kind != s.kind || controls[i]->spec.right != s.right || controls[i]->spec.left != s.left
                || (s.kind == Spec::PICTURE && !controls[i]->spec.press != !s.press);
    if (made) {
      auto fresh = std::make_unique<Control>();
      const wchar_t *type = L"STATIC";
      DWORD style = WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS;
      switch (s.kind) {
      case Spec::TEXT: style |= SS_NOPREFIX | (s.right ? SS_RIGHT : SS_LEFT); break;
      case Spec::SWATCH: case Spec::PICTURE: style |= SS_OWNERDRAW | (s.press ? SS_NOTIFY : 0); break;
      case Spec::BUTTON: type = L"BUTTON", style |= WS_TABSTOP | BS_PUSHBUTTON | BS_MULTILINE | (s.left ? BS_LEFT : BS_CENTER); break;
      case Spec::CHECK: type = L"BUTTON", style |= WS_TABSTOP | BS_AUTOCHECKBOX | BS_MULTILINE | BS_TOP; break;
      case Spec::GROUP: type = L"BUTTON", style |= BS_GROUPBOX; break;
      case Spec::COMBO: type = WC_COMBOBOXW, style |= WS_TABSTOP | WS_VSCROLL | CBS_DROPDOWNLIST; break;
      case Spec::SLIDER: type = TRACKBAR_CLASSW, style |= WS_TABSTOP | TBS_HORZ | TBS_NOTICKS; break;
      case Spec::FIELD: type = L"EDIT", style |= WS_TABSTOP | ES_AUTOHSCROLL; break;
      }
      fresh->h = CreateWindowExW(s.kind == Spec::FIELD ? WS_EX_CLIENTEDGE : 0, type, L"", style, 0, 0, 10, 10, window, nullptr, GetModuleHandleW(nullptr), nullptr);
      SetWindowLongPtrW(fresh->h, GWLP_USERDATA, (LONG_PTR)fresh.get());
      if (s.kind == Spec::FIELD) SetWindowSubclass(fresh->h, field, 1, (DWORD_PTR)fresh.get());
      if (i < controls.size()) controls[i] = std::move(fresh);
      else controls.push_back(std::move(fresh));
    }
    Control &k = *controls[i];
    Spec old = k.spec;
    k.spec = s;
    HWND h = k.h;
    if (made || old.font != s.font) SendMessageW(h, WM_SETFONT, (WPARAM)font_of(s.font), FALSE);
    if (s.kind != Spec::COMBO && s.kind != Spec::SLIDER && (made || old.text != s.text)) SetWindowTextW(h, s.text.c_str());
    if (s.kind == Spec::SLIDER && !s.text.empty()) SetWindowTextW(h, s.text.c_str()); // its name, for screen readers
    if (s.kind == Spec::CHECK) SendMessageW(h, BM_SETCHECK, s.on ? BST_CHECKED : BST_UNCHECKED, 0);
    if (s.kind == Spec::SWATCH && (made || old.colour != s.colour)) {
      if (k.brush) DeleteObject(k.brush);
      k.brush = CreateSolidBrush(s.colour);
      InvalidateRect(h, nullptr, TRUE);
    }
    if (s.kind == Spec::PICTURE && (made || old.picture != s.picture)) InvalidateRect(h, nullptr, TRUE);
    if (s.kind == Spec::COMBO) {
      if (made || old.items != s.items) {
        SendMessageW(h, CB_RESETCONTENT, 0, 0);
        int widest = 0;
        for (auto &item : s.items) {
          SendMessageW(h, CB_ADDSTRING, 0, (LPARAM)item.c_str());
          widest = std::max(widest, text_width(item, s.font));
        }
        SendMessageW(h, CB_SETDROPPEDWIDTH, std::max(s.w, widest + px(30)), 0);
      }
      if (!SendMessageW(h, CB_GETDROPPEDSTATE, 0, 0)) SendMessageW(h, CB_SETCURSEL, s.chosen, 0);
    }
    if (s.kind == Spec::SLIDER) {
      SendMessageW(h, TBM_SETRANGE, TRUE, MAKELPARAM(0, s.steps));
      if (GetCapture() != h) {
        SendMessageW(h, TBM_SETPOS, TRUE, s.at);
        k.from = s.at;
      }
    }
    EnableWindow(h, s.enabled);
    // a list's height takes in what drops down from it
    RECT now;
    GetWindowRect(h, &now);
    MapWindowPoints(nullptr, window, (POINT *)&now, 2);
    int tall = s.kind == Spec::COMBO ? px(320) : s.h;
    if (made || now.left != s.x || now.top != s.y - scroll || now.right - now.left != s.w || old.h != s.h || old.w != s.w)
      SetWindowPos(h, nullptr, s.x, s.y - scroll, s.w, tall, SWP_NOZORDER | SWP_NOACTIVATE);
    // Tab's order is the order shown; group boxes stay behind what they hold
    SetWindowPos(h, s.kind == Spec::GROUP ? HWND_BOTTOM : after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    if (s.kind != Spec::GROUP) after = h;
  }
  scrollbar(this);
}
