#include "icons.h"
#include <shellapi.h>
#include <cwchar>
#include <initializer_list>

int windows_version() {
  // (GetVersionEx answers by the manifest; this is the real one)
  OSVERSIONINFOW v = { sizeof v };
  auto ask = (LONG(WINAPI *)(OSVERSIONINFOW *))(void *)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion");
  if (!ask || ask(&v)) return 7;
  if (v.dwBuildNumber >= 22000) return 11;
  if (v.dwBuildNumber >= 10240) return 10;
  return v.dwMajorVersion > 6 || (v.dwMajorVersion == 6 && v.dwMinorVersion >= 2) ? 8 : 7;
}

// one glyph in the text's colour, on nothing; false if the font isn't there
static bool add_glyph(HIMAGELIST list, const wchar_t *face, wchar_t glyph, int size) {
  HDC dc = CreateCompatibleDC(nullptr);
  BITMAPINFO info = {};
  info.bmiHeader = { sizeof info.bmiHeader, size, -size, 1, 32, BI_RGB };
  void *bits = nullptr;
  HBITMAP bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &bits, nullptr, 0);
  HFONT font = CreateFontW(-size, 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, face);
  HGDIOBJ old_bitmap = SelectObject(dc, bitmap), old_font = SelectObject(dc, font);
  wchar_t got[LF_FACESIZE] = L"";
  GetTextFaceW(dc, LF_FACESIZE, got);
  bool there = !_wcsicmp(got, face);
  if (there) {
    RECT all = { 0, 0, size, size };
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, RGB(255, 255, 255));
    DrawTextW(dc, &glyph, 1, &all, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_NOCLIP);
    GdiFlush();
    // how white a pixel came out is how much of the ink it gets (premultiplied, as the list wants it)
    COLORREF ink = GetSysColor(COLOR_BTNTEXT);
    auto *p = (BYTE *)bits;
    for (int i = 0; i < size * size; i++, p += 4) {
      int a = p[1];
      p[0] = (BYTE)(GetBValue(ink) * a / 255), p[1] = (BYTE)(GetGValue(ink) * a / 255), p[2] = (BYTE)(GetRValue(ink) * a / 255), p[3] = (BYTE)a;
    }
  }
  SelectObject(dc, old_bitmap);
  SelectObject(dc, old_font);
  if (there) ImageList_Add(list, bitmap, nullptr);
  DeleteObject(font);
  DeleteObject(bitmap);
  DeleteDC(dc);
  return there;
}

// Windows 7's own: comctl32's standard toolbar pictures, the shell's refresh arrows, and the app's icon
static void add_system(HIMAGELIST list, int size, HINSTANCE instance) {
  HWND bar = CreateWindowExW(0, TOOLBARCLASSNAMEW, L"", WS_POPUP, 0, 0, 0, 0, nullptr, nullptr, instance, nullptr);
  SendMessageW(bar, TB_BUTTONSTRUCTSIZE, sizeof(TBBUTTON), 0);
  SendMessageW(bar, TB_LOADIMAGES, size > 20 ? IDB_STD_LARGE_COLOR : IDB_STD_SMALL_COLOR, (LPARAM)HINST_COMMCTRL);
  HIMAGELIST standard = (HIMAGELIST)SendMessageW(bar, TB_GETIMAGELIST, 0, 0);
  // false: nothing was added, and the next one would take this one's place
  auto add = [list](HICON icon) {
    bool added = icon && ImageList_ReplaceIcon(list, -1, icon) >= 0;
    if (icon) DestroyIcon(icon);
    return added;
  };
  auto std_icon = [standard](int which) { return ImageList_GetIcon(standard, which, ILD_TRANSPARENT); };
  auto standard_add = [&](int which) {
    if (!add(std_icon(which))) add(CopyIcon(LoadIconW(nullptr, (LPCWSTR)IDI_APPLICATION)));
  };
  if (!add((HICON)LoadImageW(instance, MAKEINTRESOURCEW(1), IMAGE_ICON, size, size, 0))) standard_add(STD_PROPERTIES);
  HICON refresh = nullptr, large = nullptr;
  ExtractIconExW(L"shell32.dll", 238, &large, &refresh, 1);
  if (large) DestroyIcon(large);
  if (!add(refresh)) standard_add(STD_REDOW);
  for (int which : { STD_UNDO, STD_FILENEW, STD_COPY, STD_PASTE }) standard_add(which);
  DestroyWindow(bar);
}

HIMAGELIST toolbar_icons(int windows, int size, HINSTANCE instance) {
  HIMAGELIST list = ImageList_Create(size, size, ILC_COLOR32 | ILC_MASK, ICONS, 0);
  if (windows >= 8) {
    // the same pictures, by the codes each version's font has them at
    static const wchar_t MDL[ICONS] = { 0xE700, 0xE72C, 0xE7A7, 0xE777, 0xE8C8, 0xE77F };
    static const wchar_t SYMBOL[ICONS] = { 0xE14C, 0xE149, 0xE10E, 0xE160, 0xE16F, 0xE16D };
    const wchar_t *face = windows >= 11 ? L"Segoe Fluent Icons" : windows == 10 ? L"Segoe MDL2 Assets" : L"Segoe UI Symbol";
    int i = 0;
    while (i < ICONS && add_glyph(list, face, windows >= 10 ? MDL[i] : SYMBOL[i], size)) i++;
    if (i == ICONS) return list;
    ImageList_RemoveAll(list);
  }
  add_system(list, size, instance);
  return list;
}
