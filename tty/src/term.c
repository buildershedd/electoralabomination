#include "term.h"

#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <poll.h>
#include <termios.h>
#include <unistd.h>
#include <sys/ioctl.h>

static struct termios saved;
static int raw_on;
static volatile sig_atomic_t got_winch;
static int mouse_col = 1, mouse_row = 1, mouse_press;

static void on_winch(int sig) {
  (void)sig;
  got_winch = 1;
}

void term_raw(void) {
  struct termios t;
  struct sigaction sa;
  if (!isatty(STDIN_FILENO)) return;
  tcgetattr(STDIN_FILENO, &saved);
  t = saved;
  t.c_lflag &= ~(ICANON | ECHO);
  t.c_cc[VMIN] = 1;
  t.c_cc[VTIME] = 0;
  tcsetattr(STDIN_FILENO, TCSAFLUSH, &t);
  raw_on = 1;
  sa.sa_handler = on_winch;
  sigemptyset(&sa.sa_mask);
  sa.sa_flags = 0; /* read() should return EINTR so the screen can redraw */
  sigaction(SIGWINCH, &sa, NULL);
  /* hide the cursor; report mouse clicks and movement (SGR) */
  fputs("\033[?25l\033[?1000h\033[?1003h\033[?1006h", stdout);
  fflush(stdout);
}

void term_restore(void) {
  if (!raw_on) return;
  tcsetattr(STDIN_FILENO, TCSAFLUSH, &saved);
  fputs("\033[?1006l\033[?1003l\033[?1000l\033[?25h\033[0m\n", stdout);
  fflush(stdout);
  raw_on = 0;
}

void term_size(int *rows, int *cols) {
  struct winsize w;
  if (ioctl(STDOUT_FILENO, TIOCGWINSZ, &w) == 0 && w.ws_row > 0 && w.ws_col > 0) {
    *rows = w.ws_row;
    *cols = w.ws_col;
  } else {
    *rows = 24;
    *cols = 80;
  }
}

int term_resized(void) {
  if (!got_winch) return 0;
  got_winch = 0;
  return 1;
}

int term_mouse(int *col, int *row, int *press) {
  if (col) *col = mouse_col;
  if (row) *row = mouse_row;
  if (press) *press = mouse_press;
  return 0;
}

static int read1(unsigned char *c) {
  struct pollfd p;
  int n;
  p.fd = STDIN_FILENO;
  p.events = POLLIN;
  if (poll(&p, 1, 40) <= 0) return 0;
  n = (int)read(STDIN_FILENO, c, 1);
  return n == 1;
}

static int fn_from_tilde(int num) {
  if (num >= 11 && num <= 15) return KEY_F1 + (num - 11);
  if (num == 17) return KEY_F1 + 5;
  if (num == 18) return KEY_F1 + 6;
  if (num == 19) return KEY_F1 + 7;
  if (num == 20) return KEY_F1 + 8;
  if (num == 21) return KEY_F1 + 9;
  if (num == 23) return KEY_F1 + 10;
  if (num == 24) return KEY_F1 + 11;
  return 0;
}

int term_key(void) {
  unsigned char c;
  unsigned char seq[40];
  int n, i;
  for (;;) {
    n = (int)read(STDIN_FILENO, &c, 1);
    if (n == 1) break;
    if (n < 0 && got_winch) return 0; /* caller redraws; 0 is not a key */
    return KEY_ERR;
  }
  if (c != 27) return c;
  if (!read1(&c)) return KEY_ESC;
  if (c == 'O') {
    if (!read1(&c)) return KEY_ESC;
    if (c == 'P') return KEY_F1;
    if (c == 'Q') return KEY_F1 + 1;
    if (c == 'R') return KEY_F1 + 2;
    if (c == 'S') return KEY_F1 + 3;
    if (c == 'H') return KEY_HOME;
    if (c == 'F') return KEY_END;
    return KEY_ESC;
  }
  if (c != '[') return KEY_ESC;
  n = 0;
  for (;;) {
    if (!read1(&c)) return KEY_ESC;
    if (n < (int)sizeof seq - 1) seq[n++] = c;
    if (c >= 0x40 && c <= 0x7e) break;
  }
  seq[n] = 0;
  if (n == 1) {
    if (seq[0] == 'A') return KEY_UP;
    if (seq[0] == 'B') return KEY_DOWN;
    if (seq[0] == 'C') return KEY_RIGHT;
    if (seq[0] == 'D') return KEY_LEFT;
    if (seq[0] == 'H') return KEY_HOME;
    if (seq[0] == 'F') return KEY_END;
  }
  if (seq[n - 1] == '~') {
    int num = atoi((char *)seq);
    int fn = fn_from_tilde(num);
    if (fn) return fn;
    if (num == 1 || num == 7) return KEY_HOME;
    if (num == 4 || num == 8) return KEY_END;
    if (num == 5) return KEY_PGUP;
    if (num == 6) return KEY_PGDN;
    return KEY_ESC;
  }
  if (seq[0] == '<' && (seq[n - 1] == 'M' || seq[n - 1] == 'm')) {
    int b = 0, x = 1, y = 1;
    for (i = 1; i < n && seq[i] != ';'; i++) b = b * 10 + (seq[i] - '0');
    if (i < n && seq[i] == ';') {
      for (i++, x = 0; i < n && seq[i] != ';'; i++) x = x * 10 + (seq[i] - '0');
    }
    if (i < n && seq[i] == ';') {
      for (i++, y = 0; i < n && seq[i] != 'M' && seq[i] != 'm'; i++) y = y * 10 + (seq[i] - '0');
    }
    mouse_col = x > 0 ? x : 1;
    mouse_row = y > 0 ? y : 1;
    /* button 0 press is a click; 32 and up are motion */
    mouse_press = seq[n - 1] == 'M' && b == 0;
    return KEY_MOUSE;
  }
  return KEY_ESC;
}
