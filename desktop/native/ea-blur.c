/* ea-blur: asks a Wayland compositor (KDE's KWin) to blur what is behind the app's window.
 *
 * Electron has no way to ask, and gives nobody its Wayland connection: Chromium carries a sealed copy of
 * libwayland. So graphics.cjs starts the app with this library in LD_PRELOAD. It stands between that copy and
 * the C library's connect, sendmsg and recvmsg, for the one socket that goes to the compositor, passes on
 * everything as it is, and adds a few requests of its own:
 *
 *   ext_background_effect_manager_v1   Plasma 6.7 and later (and what other blur effects for KWin read)
 *   org_kde_kwin_blur_manager          Plasma up to 6.6
 *
 * Objects on a connection are numbered by the app, one after the other, and the compositor takes only the next
 * number or one that has been given back. So before the app says anything, KEEP numbers are used once and given
 * back; the last OURS..KEEP are then this library's, far above what the app comes to use, and what the compositor
 * says to or about those is left out of what the app reads.
 *
 * To the app, from the moment it starts (main.cjs runs before Chromium connects, so this library looks first, on a
 * connection of its own): EA_BLUR ("ext", "kde", or "no" when nothing can blur) and EA_BLUR_FD, a pipe that takes the part of
 * the window to blur, one line each time: "width height x y w h x y w h ...\n", or "-\n" for nothing. The first two are
 * the size of the page those numbers are about; they are fitted to the window (the shadow round it, the page's zoom).
 * It goes out with the next frame.
 *
 * Built by build.sh; the built file is kept beside it, so that packaging needs no compiler.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/uio.h>
#include <sys/un.h>
#include <unistd.h>

#define KEEP 8192u
#define OURS (KEEP - 512u)
enum { REGISTRY = OURS, EXT, KDE, COMPOSITOR, SYNC, REGION, EFFECT0 = OURS + 16 };
#define WINDOWS 32
#define RECTS 96

static int wl = -1; /* the compositor's socket */
static ino_t wl_ino;
static int tried;
static int have_ext, can_blur, ctl = -1;

static long real_sendmsg(int fd, const struct msghdr *m, int f) { return syscall(SYS_sendmsg, fd, m, f); }
static long real_recvmsg(int fd, struct msghdr *m, int f) { return syscall(SYS_recvmsg, fd, m, f); }

/** Is `fd` still that socket? (closed, its number can come back as something else) */
static int ours_fd(int fd) {
  struct stat s;
  if (fd != wl || wl < 0) return 0;
  if (syscall(SYS_fstat, fd, &s) == 0 && S_ISSOCK(s.st_mode) && s.st_ino == wl_ino) return 1;
  wl = -1;
  return 0;
}

/* ---------- saying something ---------- */
static uint32_t say[32768];
static unsigned said;
static void put(uint32_t v) {
  if (said < sizeof say / 4) say[said++] = v;
}
static void request(uint32_t object, unsigned opcode, unsigned words) {
  put(object);
  put((8 + 4 * words) << 16 | opcode);
}
static int flush_said(int fd) {
  const char *p = (const char *)say;
  size_t left = 4u * said;
  said = 0;
  while (left) {
    struct iovec v = {(void *)p, left};
    struct msghdr m = {.msg_iov = &v, .msg_iovlen = 1};
    long n = real_sendmsg(fd, &m, MSG_NOSIGNAL | MSG_DONTWAIT);
    if (n > 0) {
      p += n;
      left -= (size_t)n;
    } else if (n < 0 && errno == EAGAIN) {
      struct pollfd q = {fd, POLLOUT, 0};
      if (poll(&q, 1, 2000) <= 0) return -1;
    } else if (n < 0 && errno != EINTR)
      return -1;
  }
  return 0;
}

/* ---------- before the app's first word ---------- */
static uint8_t early[16384];
static size_t early_n;
static uint32_t name_ext, name_kde, name_comp;
/** Reads until the compositor gives back number `last`; notes what it offers on the way. */
static int until_back(int fd, uint32_t last) {
  for (;;) {
    size_t at = 0;
    int done = 0;
    while (early_n - at >= 8) {
      uint32_t *w = (uint32_t *)(early + at), size = w[1] >> 16, op = w[1] & 0xffff;
      if (size < 8 || size > sizeof early) return -1;
      if (early_n - at < size) break;
      if (w[0] == 1 && op == 0) return -1; /* an error: the connection is lost */
      if (w[0] == 1 && op == 1 && w[2] == last) done = 1;
      if (w[0] == REGISTRY && op == 0 && size > 20) {
        const char *s = (const char *)&w[4];
        if (!strcmp(s, "ext_background_effect_manager_v1")) name_ext = w[2];
        else if (!strcmp(s, "org_kde_kwin_blur_manager")) name_kde = w[2];
        else if (!strcmp(s, "wl_compositor")) name_comp = w[2];
      }
      if (w[0] == EXT && op == 0) can_blur = w[2] & 1;
      at += size;
    }
    memmove(early, early + at, early_n -= at);
    if (done) return early_n ? -1 : 0;
    struct pollfd q = {fd, POLLIN, 0};
    int r = poll(&q, 1, 3000);
    if (r < 0 && errno == EINTR) continue;
    if (r <= 0) return -1;
    struct iovec v = {early + early_n, sizeof early - early_n};
    struct msghdr m = {.msg_iov = &v, .msg_iovlen = 1};
    long n = real_recvmsg(fd, &m, MSG_DONTWAIT);
    if (n == 0 || (n < 0 && errno != EAGAIN && errno != EINTR)) return -1;
    if (n > 0) early_n += (size_t)n;
  }
}
static void sync_as(uint32_t id) {
  request(1, 0, 1);
  put(id);
}
static void bind_as(uint32_t name, const char *interface, uint32_t id) {
  uint32_t len = (uint32_t)strlen(interface) + 1, words = (len + 3) / 4;
  char s[64] = {0};
  memcpy(s, interface, len);
  request(REGISTRY, 0, 4 + words);
  put(name);
  put(len);
  for (uint32_t i = 0; i < words; i++) {
    uint32_t v;
    memcpy(&v, s + 4 * i, 4);
    put(v);
  }
  put(1);
  put(id);
}
/** Finds what there is to ask with, and gets it. */
static int look_round(int fd) {
  request(1, 1, 1); /* wl_display.get_registry */
  put(REGISTRY);
  sync_as(SYNC);
  if (flush_said(fd) || until_back(fd, SYNC)) return -1;
  if (!name_comp || (!name_ext && !name_kde)) return 0;
  bind_as(name_comp, "wl_compositor", COMPOSITOR);
  if (name_ext) bind_as(name_ext, "ext_background_effect_manager_v1", EXT);
  else bind_as(name_kde, "org_kde_kwin_blur_manager", KDE);
  sync_as(SYNC);
  if (flush_said(fd) || until_back(fd, SYNC)) return -1;
  have_ext = !!name_ext;
  /* KWin offers the older one only while an effect that blurs is on */
  if (!have_ext) can_blur = 1;
  return 0;
}
static int greet(int fd) {
  early_n = 0;
  name_ext = name_kde = name_comp = 0;
  for (uint32_t id = 2; id <= KEEP;) {
    uint32_t end = id + 255 > KEEP ? KEEP : id + 255;
    for (; id <= end; id++) sync_as(id);
    if (flush_said(fd) || until_back(fd, end)) return -1;
  }
  return look_round(fd);
}

/* ---------- the app's requests, read as they go by ---------- */
static uint32_t registries[8], wm_base;
static struct { uint32_t xdg, surface; int window; } shells[WINDOWS];
static struct { uint32_t surface, effect; int32_t at[4]; int fresh; } windows[WINDOWS]; /* at: the window without its shadow */
static uint32_t next_effect = EFFECT0;
static int32_t line_in[2 + RECTS * 4]; /* the page's width and height, then x, y, w, h each */
static int nrects;
static int lost; /* something didn't read as expected: only pass things on from here */

static void heard(const uint32_t *w, uint32_t size) {
  uint32_t id = w[0], op = w[1] & 0xffff;
  if (id == 1 && op == 1) {
    for (int i = 0; i < 8; i++)
      if (!registries[i]) {
        registries[i] = w[2];
        break;
      }
    return;
  }
  if (op == 0)
    for (int i = 0; i < 8; i++)
      if (registries[i] && registries[i] == id) {
        const char *s = (const char *)&w[4];
        uint32_t words = (w[3] + 3) / 4;
        if (w[3] == 12 && size >= 24 + 4 * words && !memcmp(s, "xdg_wm_base", 12)) wm_base = w[5 + words];
        return;
      }
  if (wm_base && id == wm_base && op == 2) { /* get_xdg_surface(id, surface) */
    for (int i = 0; i < WINDOWS; i++)
      if (!shells[i].xdg) {
        shells[i].xdg = w[2];
        shells[i].surface = w[3];
        shells[i].window = -1;
        break;
      }
    return;
  }
  for (int i = 0; i < WINDOWS; i++)
    if (shells[i].xdg == id && id) {
      if (op == 1) /* get_toplevel: it is a window */
        for (int j = 0; j < WINDOWS; j++)
          if (!windows[j].surface) {
            windows[j].surface = shells[i].surface;
            windows[j].effect = 0;
            windows[j].at[2] = 0;
            shells[i].window = j;
            break;
          }
      if (op == 3 && shells[i].window >= 0) { /* set_window_geometry(x, y, w, h) */
        int32_t *at = windows[shells[i].window].at;
        if (memcmp(at, w + 2, 16)) windows[shells[i].window].fresh = 1;
        memcpy(at, w + 2, 16);
      }
      if (op == 0) shells[i].xdg = 0;
      return;
    }
  if (op == 0)
    for (int i = 0; i < WINDOWS; i++)
      if (windows[i].surface == id && id) windows[i].surface = 0;
}
static struct { uint32_t w[256]; uint32_t have, size; } out;
static void follow(const uint8_t *p, size_t n) {
  while (n && !lost) {
    uint32_t want = out.have < 8 ? 8 - out.have : out.size - out.have, k = n < want ? (uint32_t)n : want;
    for (uint32_t i = 0; i < k; i++)
      if (out.have + i < sizeof out.w) ((uint8_t *)out.w)[out.have + i] = p[i];
    out.have += k;
    p += k;
    n -= k;
    if (out.have == 8) {
      out.size = out.w[1] >> 16;
      if (out.size < 8 || out.size % 4) lost = 1;
    }
    if (out.have >= 8 && out.have == out.size) {
      if (out.size <= sizeof out.w) heard(out.w, out.size);
      out.have = out.size = 0;
    }
  }
}

/** What the page asked for since the last frame: the last whole line. */
static int listen_page(void) {
  static char line[4096];
  static size_t len;
  int changed = 0;
  for (;;) {
    long n = ctl < 0 ? -1 : read(ctl, line + len, sizeof line - 1 - len);
    if (n <= 0) return changed;
    len += (size_t)n;
    line[len] = 0;
    char *end = memrchr(line, '\n', len);
    if (!end) {
      if (len == sizeof line - 1) len = 0;
      continue;
    }
    *end = 0;
    char *s = strrchr(line, '\n');
    s = s ? s + 1 : line;
    int k = 0;
    while (k < 2 + RECTS * 4) {
      while (*s == ' ') s++;
      int minus = *s == '-' && s++, v = 0;
      if (*s < '0' || *s > '9') break;
      while (*s >= '0' && *s <= '9') v = v < 100000 ? 10 * v + (*s++ - '0') : (s++, v);
      line_in[k++] = minus ? -v : v;
    }
    nrects = k < 6 || !line_in[0] || !line_in[1] ? 0 : (k - 2) / 4;
    changed = 1;
    len -= (size_t)(end + 1 - line);
    memmove(line, end + 1, len);
  }
}

static int32_t fit(int32_t v, int32_t window, int32_t page) { return (int32_t)(((int64_t)v * window + page / 2) / page); }
static void dress(int all) {
  for (int i = 0; i < WINDOWS; i++) {
    if (!windows[i].surface || windows[i].at[2] <= 0 || !(all || windows[i].fresh)) continue;
    windows[i].fresh = 0;
    if (!windows[i].effect) {
      if (!nrects || next_effect >= KEEP) continue;
      windows[i].effect = next_effect++;
      request(have_ext ? EXT : KDE, have_ext ? 1 : 0, 2);
      put(windows[i].effect);
      put(windows[i].surface);
    }
    if (have_ext && !nrects) {
      request(windows[i].effect, 1, 1);
      put(0);
      continue;
    }
    request(COMPOSITOR, 1, 1);
    put(REGION);
    for (int r = 0; r < nrects; r++) {
      const int32_t *q = line_in + 2 + 4 * r, *at = windows[i].at;
      int32_t to[4];
      for (int k = 0; k < 2; k++) {
        to[k] = at[k] + fit(q[k], at[2 + k], line_in[k]);
        to[2 + k] = at[k] + fit(q[k] + q[2 + k], at[2 + k], line_in[k]) - to[k];
      }
      request(REGION, 1, 4);
      for (int k = 0; k < 4; k++) put((uint32_t)to[k]);
    }
    if (!nrects) { /* to the older one no region means all of the window: a point outside it, then */
      request(REGION, 1, 4);
      put((uint32_t)-9);
      put((uint32_t)-9);
      put(1);
      put(1);
    }
    request(windows[i].effect, 1, 1);
    put(REGION);
    if (!have_ext) request(windows[i].effect, 0, 0);
    request(REGION, 0, 0);
  }
}

/* ---------- the C library's three ---------- */
#define EXPORT __attribute__((visibility("default")))

/** Where the compositor listens, as libwayland finds it. */
static socklen_t compositor(struct sockaddr_un *u) {
  const char *display = getenv("WAYLAND_DISPLAY"), *dir = getenv("XDG_RUNTIME_DIR");
  if (!display || !*display) display = "wayland-0";
  if (display[0] == '/') dir = "";
  else if (!dir || dir[0] != '/') return 0;
  size_t a = strlen(dir), b = strlen(display);
  if (a + b + 2 > sizeof u->sun_path) return 0;
  memset(u, 0, sizeof *u);
  u->sun_family = AF_UNIX;
  memcpy(u->sun_path, dir, a);
  if (a) u->sun_path[a++] = '/';
  memcpy(u->sun_path + a, display, b);
  return (socklen_t)(offsetof(struct sockaddr_un, sun_path) + a + b + 1);
}
static int new_connection(void) {
  struct sockaddr_un u;
  socklen_t len = compositor(&u);
  int fd = len ? socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0) : -1;
  if (fd >= 0 && syscall(SYS_connect, fd, &u, len)) {
    syscall(SYS_close, fd);
    fd = -1;
  }
  return fd;
}

EXPORT int connect(int fd, const struct sockaddr *addr, socklen_t len) {
  int r = (int)syscall(SYS_connect, fd, addr, len), e = errno;
  if (ctl < 0 || tried || r || !addr || addr->sa_family != AF_UNIX || len <= sizeof(sa_family_t) || len > sizeof(struct sockaddr_un)) return r;
  struct sockaddr_un u, to = {0};
  memcpy(&to, addr, len);
  if (!compositor(&u) || strncmp(to.sun_path, u.sun_path, sizeof u.sun_path)) return r;
  tried = 1;
  struct stat s;
  if (syscall(SYS_fstat, fd, &s) == 0 && greet(fd) == 0 && can_blur) {
    wl_ino = s.st_ino;
    __atomic_store_n(&wl, fd, __ATOMIC_RELEASE);
  } else { /* something went wrong halfway: the app gets a connection nobody has touched */
    int again = new_connection();
    if (again >= 0) {
      dup3(again, fd, O_CLOEXEC);
      syscall(SYS_close, again);
    }
  }
  errno = e;
  return r;
}

EXPORT ssize_t sendmsg(int fd, const struct msghdr *m, int flags) {
  if (fd != wl || !ours_fd(fd) || lost) return real_sendmsg(fd, m, flags);
  int e = errno;
  if (!out.have && listen_page()) {
    dress(1);
    if (said && flush_said(fd)) lost = 1;
  }
  errno = e;
  long n = real_sendmsg(fd, m, flags);
  if (n <= 0) return n;
  e = errno;
  size_t left = (size_t)n;
  for (size_t i = 0; i < m->msg_iovlen && left; i++) {
    size_t k = m->msg_iov[i].iov_len < left ? m->msg_iov[i].iov_len : left;
    follow(m->msg_iov[i].iov_base, k);
    left -= k;
  }
  if (!lost && !out.have && ctl >= 0) {
    dress(0);
    if (said && flush_said(fd)) lost = 1;
  }
  errno = e;
  return n;
}

/** The compositor's events without this library's. A message can come in pieces. */
static uint8_t held[12];
static size_t held_n, pass_n, drop_n;
static size_t sift(const uint8_t *in, size_t n, uint8_t *to) {
  size_t m = 0, i = 0;
  while (i < n) {
    if (pass_n || drop_n) {
      size_t *c = pass_n ? &pass_n : &drop_n, k = n - i < *c ? n - i : *c;
      if (c == &pass_n) {
        memcpy(to + m, in + i, k);
        m += k;
      }
      *c -= k;
      i += k;
      continue;
    }
    uint32_t w[3] = {0};
    size_t have = n - i;
    memcpy(w, in + i, have < 12 ? have : 12);
    int back = have >= 8 && w[0] == 1 && (w[1] & 0xffff) == 1;
    if (have < 8 || (back && have < 12)) {
      memcpy(held, in + i, held_n = have);
      break;
    }
    uint32_t id = back ? w[2] : w[0], size = w[1] >> 16;
    if (size < 8) size = 8;
    if (id >= OURS && id <= KEEP) drop_n = size;
    else pass_n = size;
  }
  return m;
}

EXPORT ssize_t recvmsg(int fd, struct msghdr *m, int flags) {
  if (fd != wl || !ours_fd(fd) || (flags & MSG_PEEK)) return real_recvmsg(fd, m, flags);
  static uint8_t in[65536 + 12], got[65536 + 12];
  size_t cap = 0;
  for (size_t i = 0; i < m->msg_iovlen; i++) cap += m->msg_iov[i].iov_len;
  if (cap > 65536) cap = 65536;
  if (cap <= held_n) return errno = EAGAIN, -1;
  struct iovec *iov = m->msg_iov, v;
  size_t iovlen = m->msg_iovlen, control = m->msg_controllen;
  for (;;) {
    size_t h = held_n;
    memcpy(in, held, h);
    v.iov_base = in + h;
    v.iov_len = cap - h;
    m->msg_iov = &v;
    m->msg_iovlen = 1;
    m->msg_controllen = control;
    long n = real_recvmsg(fd, m, flags);
    m->msg_iov = iov;
    m->msg_iovlen = iovlen;
    if (n <= 0) return n;
    held_n = 0;
    size_t k = sift(in, h + (size_t)n, got), at = 0;
    if (!k) { /* only ours: to the app that is nothing yet, not the end */
      flags |= MSG_DONTWAIT;
      continue;
    }
    for (size_t i = 0; i < iovlen && at < k; i++) {
      size_t c = iov[i].iov_len < k - at ? iov[i].iov_len : k - at;
      memcpy(iov[i].iov_base, got + at, c);
      at += c;
    }
    return (ssize_t)k;
  }
}

/** Runs as the app is loaded. What the app starts itself (a browser for a link, its helpers) doesn't get this library. */
__attribute__((constructor)) static void begin(void) {
  const char *before = getenv("EA_BLUR_PRELOAD");
  if (before && *before) setenv("LD_PRELOAD", before, 1);
  else unsetenv("LD_PRELOAD");
  unsetenv("EA_BLUR_PRELOAD");
  unsetenv("EA_BLUR_FD");
  setenv("EA_BLUR", "no", 1);
  int fd = new_connection(), p[2];
  if (fd < 0) return;
  if (greet(fd) == 0 && can_blur && pipe2(p, O_CLOEXEC | O_NONBLOCK) == 0) {
    char n[16], *q = n + sizeof n - 1;
    *q = 0;
    for (int v = p[1]; v || q == n + sizeof n - 1; v /= 10) *--q = (char)('0' + v % 10);
    ctl = p[0];
    setenv("EA_BLUR_FD", q, 1);
    setenv("EA_BLUR", have_ext ? "ext" : "kde", 1);
  }
  syscall(SYS_close, fd);
}
