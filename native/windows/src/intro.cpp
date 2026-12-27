#include "intro.h"
#include <objidl.h>
#include <gdiplus.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <mmsystem.h>
#include <algorithm>
#include <cmath>
#include <vector>

using json = nlohmann::json;

namespace intro {
namespace {

constexpr int W = 1920, H = 1080;
enum { ID_PLAY = 101, ID_SOUND, ID_SKIP };
#define WM_FRAME (WM_APP + 20)
#define WM_OVER (WM_APP + 21) // lParam: it failed

struct Line { double from, to; std::wstring text; };

decltype(&::MFStartup) mfStartup;
decltype(&::MFShutdown) mfShutdown;
decltype(&::MFCreateAttributes) mfAttributes;
decltype(&::MFCreateMediaType) mfType;
decltype(&::MFCreateSourceReaderFromURL) mfReader;

template <class T> bool load(T &fn, const wchar_t *dll, const char *name) {
  HMODULE m = LoadLibraryW(dll);
  fn = m ? reinterpret_cast<T>(reinterpret_cast<void *>(GetProcAddress(m, name))) : nullptr;
  return fn != nullptr;
}
bool media() {
  return load(mfStartup, L"mfplat.dll", "MFStartup") && load(mfShutdown, L"mfplat.dll", "MFShutdown") && load(mfAttributes, L"mfplat.dll", "MFCreateAttributes")
      && load(mfType, L"mfplat.dll", "MFCreateMediaType") && load(mfReader, L"mfreadwrite.dll", "MFCreateSourceReaderFromURL");
}
template <class T> void release(T *&p) {
  if (p) p->Release();
  p = nullptr;
}

struct Film {
  HWND window = nullptr, play = nullptr, sound = nullptr, skipper = nullptr;
  std::wstring folder;
  std::vector<Line> lines;
  double seam = 2.2;
  bool rtl = false, updated = false, held = false;
  std::function<void(bool)> done;

  HANDLE thread = nullptr, go = nullptr, stop = nullptr;
  CRITICAL_SECTION lock;
  HDC dc = nullptr;
  HBITMAP bitmap = nullptr;
  void *bits = nullptr; // the picture: W × H, top down
  volatile LONG muted = 0, drawn = 0;
  ULONG_PTR gdiplus = 0;
  Gdiplus::PrivateFontCollection *fonts = nullptr;
} *film = nullptr;

std::wstring wide(const std::string &s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  std::wstring w(n, 0);
  if (n) MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), &w[0], n);
  return w;
}

/* ── the words, on the app's own headline plate ── */
// Oswald has Latin and Cyrillic; other writing gets a font of Windows' own
const wchar_t *system_face(const std::wstring &s) {
  for (wchar_t c : s) {
    if (c >= 0x3040 && c <= 0x30FF) return L"Meiryo";
    if (c >= 0xAC00 && c <= 0xD7AF) return L"Malgun Gothic";
    if (c >= 0x2E80 && c <= 0x9FFF) return L"Microsoft YaHei";
    if (c >= 0x0900 && c <= 0x0DFF) return L"Nirmala UI";
    if (c >= 0x0E00 && c <= 0x0E7F) return L"Leelawadee UI";
    if ((c >= 0x0370 && c <= 0x03FF) || (c >= 0x0590 && c <= 0x06FF)) return L"Segoe UI";
  }
  return nullptr;
}
double out_expo(double k) { return k >= 1 ? 1 : 1 - pow(2, -10 * k); }
double clamp(double v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
void plate(Film &f, Gdiplus::Graphics &g, const Line &l, double t) {
  using namespace Gdiplus;
  double in = out_expo(clamp((t - l.from) / 0.55)), out = pow(clamp((t - l.to) / 0.35), 3);
  if (t < l.from || out > 0.94) return;
  std::wstring caps = l.text;
  CharUpperBuffW(&caps[0], (DWORD)caps.size());
  const wchar_t *other = system_face(caps);
  FontFamily own;
  int found = 0;
  if (!other && f.fonts) f.fonts->GetFamilies(1, &own, &found);
  FontFamily theirs(other ? other : L"Segoe UI");
  const FontFamily *family = found ? &own : theirs.IsAvailable() ? &theirs : FontFamily::GenericSansSerif();
  Font font(family, 82, FontStyleBold, UnitPixel);
  StringFormat format(StringFormat::GenericTypographic());
  format.SetFormatFlags(format.GetFormatFlags() | StringFormatFlagsNoWrap | StringFormatFlagsNoClip | (f.rtl ? StringFormatFlagsDirectionRightToLeft : 0));
  RectF size;
  g.MeasureString(caps.c_str(), -1, &font, PointF(0, 0), &format, &size);
  const REAL slant = 34, height = 118, top = H - 184 - height, width = size.Width + 138;
  const REAL x = (REAL)(f.rtl ? W - 110 - width - out * 60 + (1 - in) * 40 : 110 + out * 60 - (1 - in) * 40);
  const REAL left = (REAL)(out * width), right = (REAL)(in * width);
  PointF shape[] = { { x + left + slant, top }, { x + right, top }, { x + right - slant, top + height }, { x + left, top + height } };
  GraphicsPath clip;
  clip.AddPolygon(shape, 4);
  SolidBrush white(Color(255, 255, 255, 255)), ink(Color(255, 0x1b, 0, 0x35));
  g.FillPath(&white, &clip);
  GraphicsState before = g.Save();
  g.SetClip(&clip);
  const double rise = 1 - clamp((t - l.from - 0.1) / 0.4);
  const REAL at = (REAL)(top + (height - size.Height) / 2 + rise * rise * rise * 96);
  g.DrawString(caps.c_str(), -1, &font, PointF(f.rtl ? x + 74 + size.Width : x + 64, at), &format, &ink);
  LinearGradientBrush bar(PointF(x - 1, 0), PointF(x + width + 1, 0), Color(255, 0x2f, 0x46, 255), Color(255, 0xe1, 0x06, 0));
  Color stops[] = { Color(255, 0x2f, 0x46, 255), Color(255, 0x9a, 0x2a, 0xd4), Color(255, 0xe1, 0x06, 0) };
  REAL where[] = { 0, 0.5f, 1 };
  bar.SetInterpolationColors(stops, where, 3);
  g.FillRectangle(&bar, x, top + height - 10, width, 10.0f);
  g.Restore(before);
}

/* ── one film file ── */
struct Reader {
  IMFSourceReader *r = nullptr;
  LONG stride = 0;
  UINT32 rows = H, columns = W;
  std::vector<BYTE> sound; // the whole track, as 16-bit PCM
  WAVEFORMATEX wave = {};
  ~Reader() { release(r); }
};
// one stream and no other: a reader left to hold the rest can stall
void only(IMFSourceReader *r, DWORD stream) {
  r->SetStreamSelection((DWORD)MF_SOURCE_READER_ALL_STREAMS, FALSE);
  r->SetStreamSelection(stream, TRUE);
}
bool set_type(IMFSourceReader *r, DWORD stream, REFGUID major, REFGUID sub) {
  IMFMediaType *t = nullptr;
  if (FAILED(mfType(&t))) return false;
  t->SetGUID(MF_MT_MAJOR_TYPE, major);
  t->SetGUID(MF_MT_SUBTYPE, sub);
  if (sub == MFAudioFormat_PCM) t->SetUINT32(MF_MT_AUDIO_BITS_PER_SAMPLE, 16);
  HRESULT done = r->SetCurrentMediaType(stream, nullptr, t);
  release(t);
  return SUCCEEDED(done);
}
// the decoder's own NV12 is asked for, and turned to RGB here (not every Windows' reader will)
bool open(Reader &out, const std::wstring &path) {
  if (FAILED(mfReader(path.c_str(), nullptr, &out.r))) return false;
  only(out.r, (DWORD)MF_SOURCE_READER_FIRST_VIDEO_STREAM);
  if (!set_type(out.r, (DWORD)MF_SOURCE_READER_FIRST_VIDEO_STREAM, MFMediaType_Video, MFVideoFormat_NV12)) return false;
  IMFMediaType *t = nullptr;
  if (FAILED(out.r->GetCurrentMediaType((DWORD)MF_SOURCE_READER_FIRST_VIDEO_STREAM, &t))) return false;
  UINT64 size = 0;
  if (SUCCEEDED(t->GetUINT64(MF_MT_FRAME_SIZE, &size))) out.columns = (UINT32)(size >> 32), out.rows = (UINT32)size;
  UINT32 stride = 0;
  out.stride = SUCCEEDED(t->GetUINT32(MF_MT_DEFAULT_STRIDE, &stride)) ? (LONG)stride : (LONG)out.columns;
  release(t);
  return out.columns >= W && out.rows >= H && out.stride >= (LONG)out.columns;
}
// BT.709, video range, into the top-down BGRX picture
void to_rgb(const BYTE *luma, const BYTE *chroma, size_t stride, BYTE *out) {
  static BYTE clip[1024];
  if (!clip[1023])
    for (int i = 0; i < 1024; i++) clip[i] = (BYTE)std::max(0, std::min(255, i - 384));
  for (int y = 0; y < H; y++) {
    const BYTE *l = luma + y * stride, *c = chroma + (y / 2) * stride;
    BYTE *to = out + (size_t)y * W * 4;
    for (int x = 0; x < W; x += 2) {
      const int u = c[x] - 128, v = c[x + 1] - 128;
      const int r = 459 * v + 128, g = -55 * u - 136 * v + 128, b = 541 * u + 128;
      for (int k = 0; k < 2; k++, to += 4) {
        const int base = 298 * (l[x + k] - 16);
        to[0] = clip[384 + ((base + b) >> 8)];
        to[1] = clip[384 + ((base + g) >> 8)];
        to[2] = clip[384 + ((base + r) >> 8)];
      }
    }
  }
}
// the audio track, all of it (half a minute is a few megabytes)
void hear(Reader &in, const std::wstring &path) {
  IMFSourceReader *r = nullptr;
  if (FAILED(mfReader(path.c_str(), nullptr, &r))) return;
  const DWORD audio = (DWORD)MF_SOURCE_READER_FIRST_AUDIO_STREAM;
  IMFMediaType *t = nullptr;
  only(r, audio);
  if (set_type(r, audio, MFMediaType_Audio, MFAudioFormat_PCM) && SUCCEEDED(r->GetCurrentMediaType(audio, &t))) {
    UINT32 channels = 2, rate = 48000;
    t->GetUINT32(MF_MT_AUDIO_NUM_CHANNELS, &channels);
    t->GetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, &rate);
    release(t);
    in.wave = { WAVE_FORMAT_PCM, (WORD)channels, rate, rate * channels * 2, (WORD)(channels * 2), 16, 0 };
    for (;;) {
      DWORD flags = 0;
      IMFSample *s = nullptr;
      if (FAILED(r->ReadSample(audio, 0, nullptr, &flags, nullptr, &s))) break;
      IMFMediaBuffer *b = nullptr;
      if (s && SUCCEEDED(s->ConvertToContiguousBuffer(&b))) {
        BYTE *p = nullptr;
        DWORD n = 0;
        if (SUCCEEDED(b->Lock(&p, nullptr, &n))) {
          in.sound.insert(in.sound.end(), p, p + n);
          b->Unlock();
        }
        release(b);
      }
      release(s);
      if (flags & MF_SOURCE_READERF_ENDOFSTREAM) break;
    }
  }
  release(t);
  release(r);
}

/* ── playing, on its own thread ── */
struct Sound {
  HWAVEOUT out = nullptr;
  WAVEHDR head = {};
  std::vector<BYTE> kept, playing;
  LARGE_INTEGER began, rate;
  double from = 0; // the film's time when it began
  void start(const Reader &in, double at, double fade) {
    from = at;
    size_t skip = std::min(in.sound.size(), (size_t)(at * in.wave.nSamplesPerSec) * in.wave.nBlockAlign);
    kept.assign(in.sound.begin() + skip, in.sound.end());
    if (fade > 0 && in.wave.nBlockAlign) {
      const size_t frames = std::min(kept.size() / in.wave.nBlockAlign, (size_t)(fade * in.wave.nSamplesPerSec));
      short *p = (short *)kept.data();
      for (size_t i = 0; i < frames; i++)
        for (int c = 0; c < in.wave.nChannels; c++) p[i * in.wave.nChannels + c] = (short)(p[i * in.wave.nChannels + c] * (double)i / frames);
    }
    playing = kept;
    if (!playing.empty() && waveOutOpen(&out, WAVE_MAPPER, &in.wave, 0, 0, CALLBACK_NULL) == MMSYSERR_NOERROR) {
      head.lpData = (LPSTR)playing.data();
      head.dwBufferLength = (DWORD)playing.size();
      waveOutPrepareHeader(out, &head, sizeof head);
      waveOutWrite(out, &head, sizeof head);
    } else out = nullptr;
    QueryPerformanceFrequency(&rate);
    QueryPerformanceCounter(&began);
  }
  // the sound's own clock, and the computer's where there's no sound to give
  double now(const WAVEFORMATEX &wave) const {
    if (out) {
      MMTIME at = {};
      at.wType = TIME_BYTES;
      if (waveOutGetPosition(out, &at, sizeof at) == MMSYSERR_NOERROR && at.wType == TIME_BYTES && !(head.dwFlags & WHDR_DONE))
        return from + (double)at.u.cb / wave.nAvgBytesPerSec;
    }
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return from + (double)(t.QuadPart - began.QuadPart) / rate.QuadPart;
  }
  // muting quiets this film alone, never the system's volume for the app
  void mute(bool on) {
    if (playing.empty()) return;
    if (on) memset(playing.data(), 0, playing.size());
    else memcpy(playing.data(), kept.data(), kept.size());
  }
  ~Sound() {
    if (!out) return;
    waveOutReset(out);
    waveOutUnprepareHeader(out, &head, sizeof head);
    waveOutClose(out);
  }
};

void draw(Film &f, const Reader &in, IMFSample *s, double t, bool words) {
  IMFMediaBuffer *b = nullptr;
  if (FAILED(s->ConvertToContiguousBuffer(&b))) return;
  BYTE *p = nullptr;
  DWORD n = 0;
  if (SUCCEEDED(b->Lock(&p, nullptr, &n))) {
    const size_t stride = (size_t)in.stride;
    if ((size_t)n >= stride * in.rows * 3 / 2) {
      EnterCriticalSection(&f.lock);
      to_rgb(p, p + stride * in.rows, stride, (BYTE *)f.bits);
      if (words) {
        Gdiplus::Bitmap over(W, H, W * 4, PixelFormat32bppRGB, (BYTE *)f.bits);
        Gdiplus::Graphics g(&over);
        g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
        g.SetTextRenderingHint(Gdiplus::TextRenderingHintAntiAlias);
        for (auto &l : f.lines) plate(f, g, l, t);
      }
      LeaveCriticalSection(&f.lock);
      InterlockedExchange(&f.drawn, 1);
      PostMessageW(f.window, WM_FRAME, 0, 0);
    }
    b->Unlock();
  }
  release(b);
}

IMFSample *next(Reader &in, double &t, bool &over) {
  DWORD flags = 0;
  LONGLONG at = 0;
  IMFSample *s = nullptr;
  if (FAILED(in.r->ReadSample((DWORD)MF_SOURCE_READER_FIRST_VIDEO_STREAM, 0, nullptr, &flags, &at, &s))) {
    over = true;
    return nullptr;
  }
  over = (flags & (MF_SOURCE_READERF_ENDOFSTREAM | MF_SOURCE_READERF_ERROR)) != 0;
  t = at / 1e7;
  return s;
}
void seek(Reader &in, double at) {
  PROPVARIANT p;
  PropVariantInit(&p);
  p.vt = VT_I8;
  p.hVal.QuadPart = (LONGLONG)(at * 1e7);
  in.r->SetCurrentPosition(GUID_NULL, p);
}
// false if asked to stop
bool play(Film &f, Reader &in, double from, double fade, bool words) {
  if (from > 0) seek(in, from);
  Sound sound;
  sound.start(in, from, fade);
  bool muted = false, over = false;
  double shown = -1;
  while (!over) {
    if (WaitForSingleObject(f.stop, 0) == WAIT_OBJECT_0) return false;
    double t = 0;
    IMFSample *s = next(in, t, over);
    if (!s) continue;
    if (t >= from - 0.02) {
      for (;;) {
        if (muted != (f.muted != 0)) sound.mute(muted = f.muted != 0);
        const double wait = t - sound.now(in.wave);
        if (wait <= 0.001) break;
        if (WaitForSingleObject(f.stop, (DWORD)std::min(wait * 1000, 30.0) + 1) == WAIT_OBJECT_0) {
          release(s);
          return false;
        }
      }
      // a slow computer skips pictures to stay with the sound, but never goes long without one
      if (sound.now(in.wave) - t < 0.05 || t - shown > 0.1) draw(f, in, s, shown = t, words);
    }
    release(s);
  }
  return true;
}

DWORD WINAPI run(void *p) {
  Film &f = *(Film *)p;
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  bool failed = true;
  if (SUCCEEDED(mfStartup(MF_VERSION, MFSTARTUP_LITE))) {
    {
      Reader trailer, rename;
      const std::wstring at = f.folder + L"\\intro\\";
      if (open(trailer, at + L"trailer.mp4")) {
        hear(trailer, at + L"trailer.mp4");
        failed = false;
        bool going = true;
        double from = 0, fade = 0;
        if (f.held) {
          seek(trailer, f.seam);
          double t = 0;
          bool over = false;
          for (int i = 0; i < 240 && !over; i++) {
            IMFSample *s = next(trailer, t, over);
            if (s && t >= f.seam - 0.02) {
              draw(f, trailer, s, t, false);
              release(s);
              break;
            }
            release(s);
          }
          HANDLE either[] = { f.go, f.stop };
          going = WaitForMultipleObjects(2, either, FALSE, INFINITE) == WAIT_OBJECT_0;
          seek(trailer, 0);
        } else if (f.updated && open(rename, at + L"rename.mp4")) {
          hear(rename, at + L"rename.mp4");
          going = play(f, rename, 0, 0, false);
          from = f.seam, fade = 0.26;
        }
        if (going) play(f, trailer, from, fade, true);
      }
    }
    mfShutdown();
  }
  CoUninitialize();
  if (WaitForSingleObject(f.stop, 0) != WAIT_OBJECT_0) PostMessageW(f.window, WM_OVER, 0, failed);
  return 0;
}

/* ── its window ── */
void lay() {
  Film &f = *film;
  RECT r;
  GetClientRect(f.window, &r);
  HDC dc = GetDC(f.window);
  const int dpi = GetDeviceCaps(dc, LOGPIXELSX);
  ReleaseDC(f.window, dc);
  const int gap = MulDiv(16, dpi, 96), height = MulDiv(30, dpi, 96), width = MulDiv(96, dpi, 96), small = MulDiv(80, dpi, 96);
  int x = r.right - gap - width;
  const int y = r.bottom - gap - height;
  MoveWindow(f.skipper, x, y, width, height, TRUE);
  x -= small + gap / 2;
  MoveWindow(f.sound, x, y, small, height, TRUE);
  MoveWindow(f.play, f.held ? x + small - width : x, y, width, height, TRUE);
}
void paint(HWND window) {
  Film &f = *film;
  PAINTSTRUCT ps;
  HDC dc = BeginPaint(window, &ps);
  SetLayout(dc, 0);
  RECT r;
  GetClientRect(window, &r);
  HBRUSH night = CreateSolidBrush(RGB(0x0d, 0x00, 0x1f));
  double k = std::min(r.right / (double)W, r.bottom / (double)H);
  const int w = (int)(W * k), h = (int)(H * k), x = (r.right - w) / 2, y = (r.bottom - h) / 2;
  if (f.drawn) {
    RECT bars[] = { { 0, 0, r.right, y }, { 0, y + h, r.right, r.bottom }, { 0, y, x, y + h }, { x + w, y, r.right, y + h } };
    for (RECT &b : bars) FillRect(dc, &b, night);
    EnterCriticalSection(&f.lock);
    SetStretchBltMode(dc, HALFTONE);
    SetBrushOrgEx(dc, 0, 0, nullptr);
    StretchBlt(dc, x, y, w, h, f.dc, 0, 0, W, H, SRCCOPY);
    LeaveCriticalSection(&f.lock);
  } else FillRect(dc, &r, night);
  DeleteObject(night);
  EndPaint(window, &ps);
}
void close(bool shown);
LRESULT CALLBACK proc(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (film && film->window == window) switch (message) {
    case WM_PAINT: paint(window); return 0;
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: if (film->skipper) lay(); return 0;
    case WM_FRAME: InvalidateRect(window, nullptr, FALSE); return 0;
    case WM_OVER: close(!l); return 0;
    case WM_COMMAND:
      switch (LOWORD(w)) {
      case ID_SKIP: case IDCANCEL: close(true); break;
      case ID_PLAY:
        film->held = false;
        ShowWindow(film->play, SW_HIDE);
        ShowWindow(film->sound, SW_SHOW);
        SetFocus(film->skipper);
        SetEvent(film->go);
        break;
      case ID_SOUND:
        InterlockedExchange(&film->muted, SendMessageW(film->sound, BM_GETCHECK, 0, 0) != BST_CHECKED);
        break;
      }
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}
void close(bool shown) {
  if (!film) return;
  Film *f = film;
  SetEvent(f->stop);
  if (f->thread) {
    WaitForSingleObject(f->thread, INFINITE);
    CloseHandle(f->thread);
  }
  film = nullptr;
  HWND parent = GetParent(f->window);
  DestroyWindow(f->window);
  RedrawWindow(parent, nullptr, nullptr, RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN);
  CloseHandle(f->go);
  CloseHandle(f->stop);
  DeleteDC(f->dc);
  DeleteObject(f->bitmap);
  delete f->fonts;
  Gdiplus::GdiplusShutdown(f->gdiplus);
  DeleteCriticalSection(&f->lock);
  auto done = f->done;
  delete f;
  if (done) done(shown);
}

HWND button(const wchar_t *text, int id, HFONT font) {
  HWND b = CreateWindowExW(0, L"BUTTON", text, WS_CHILD | WS_VISIBLE | WS_TABSTOP | BS_PUSHBUTTON, 0, 0, 0, 0, film->window, (HMENU)(INT_PTR)id, GetModuleHandleW(nullptr), nullptr);
  SendMessageW(b, WM_SETFONT, (WPARAM)font, TRUE);
  return b;
}

} // namespace

bool start(HWND parent, const std::wstring &folder, const json &info, bool updated, bool held, HFONT font, std::function<void(bool)> done) {
  if (film || !info.is_object() || !media() || GetFileAttributesW((folder + L"\\intro\\trailer.mp4").c_str()) == INVALID_FILE_ATTRIBUTES) return false;
  WNDCLASSW c = {};
  c.lpfnWndProc = proc;
  c.hInstance = GetModuleHandleW(nullptr);
  c.hCursor = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW);
  c.lpszClassName = L"ElectoralFilm";
  RegisterClassW(&c);
  Film *f = new Film;
  film = f;
  f->folder = folder, f->updated = updated, f->held = held, f->done = done;
  f->seam = info.value("seam", 2.2);
  f->rtl = info.value("rtl", false);
  for (auto &l : info.value("lines", json::array())) f->lines.push_back({ l.value("from", 0.0), l.value("to", 0.0), wide(l.value("text", "")) });
  Gdiplus::GdiplusStartupInput in;
  Gdiplus::GdiplusStartup(&f->gdiplus, &in, nullptr);
  f->fonts = new Gdiplus::PrivateFontCollection;
  f->fonts->AddFontFile((folder + L"\\intro\\Oswald-Bold.ttf").c_str());
  InitializeCriticalSection(&f->lock);
  BITMAPINFO bi = {};
  bi.bmiHeader = { sizeof(BITMAPINFOHEADER), W, -H, 1, 32, BI_RGB };
  f->dc = CreateCompatibleDC(nullptr);
  f->bitmap = CreateDIBSection(f->dc, &bi, DIB_RGB_COLORS, &f->bits, nullptr, 0);
  SelectObject(f->dc, f->bitmap);
  f->go = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  f->stop = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  f->window = CreateWindowExW(WS_EX_CONTROLPARENT | WS_EX_NOINHERITLAYOUT, c.lpszClassName, L"", WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, 0, 0, parent, nullptr, c.hInstance, nullptr);
  SetWindowLongPtrW(f->window, GWL_EXSTYLE, GetWindowLongPtrW(f->window, GWL_EXSTYLE) & ~(LONG_PTR)WS_EX_LAYOUTRTL);
  f->play = button(wide(info.value("play", "Play")).c_str(), ID_PLAY, font);
  // held down while the sound is on
  f->sound = button(wide(info.value("sound", "Sound")).c_str(), ID_SOUND, font);
  SetWindowLongPtrW(f->sound, GWL_STYLE, GetWindowLongPtrW(f->sound, GWL_STYLE) | BS_AUTOCHECKBOX | BS_PUSHLIKE);
  SendMessageW(f->sound, BM_SETCHECK, BST_CHECKED, 0);
  f->skipper = button(wide(info.value("skip", "Skip")).c_str(), ID_SKIP, font);
  ShowWindow(f->play, held ? SW_SHOW : SW_HIDE);
  ShowWindow(f->sound, held ? SW_HIDE : SW_SHOW);
  fit();
  ShowWindow(f->window, SW_SHOW);
  SetFocus(f->skipper);
  f->thread = CreateThread(nullptr, 0, run, f, 0, nullptr);
  return true;
}
HWND view() { return film ? film->window : nullptr; }
void fit() {
  if (!film) return;
  RECT r;
  GetClientRect(GetParent(film->window), &r);
  SetWindowPos(film->window, HWND_TOP, 0, 0, r.right, r.bottom, SWP_NOACTIVATE);
  lay();
}
void skip() { close(true); }
void abandon() { close(false); }

} // namespace intro
