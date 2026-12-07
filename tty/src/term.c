#include "term.h"

#include <signal.h>
#include <stdio.h>
#include <poll.h>
#include <termios.h>
#include <unistd.h>
#include <sys/ioctl.h>

static struct termios saved;
static int raw_on;
static volatile sig_atomic_t got_winch;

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
  fputs("\033[?25l", stdout);
  fflush(stdout);
}

void term_restore(void) {
  if (!raw_on) return;
  tcsetattr(STDIN_FILENO, TCSAFLUSH, &saved);
  fputs("\033[?25h\033[0m\n", stdout);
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

int term_key(void) {
  unsigned char c;
  unsigned char seq[8];
  struct pollfd p;
  int n;
  for (;;) {
    n = (int)read(STDIN_FILENO, &c, 1);
    if (n == 1) break;
    if (n < 0 && got_winch) return 0; /* caller redraws; 0 is not a key */
    return KEY_ERR;
  }
  if (c != 27) return c;
  p.fd = STDIN_FILENO;
  p.events = POLLIN;
  if (poll(&p, 1, 40) <= 0) return KEY_ESC;
  n = (int)read(STDIN_FILENO, seq, sizeof seq);
  if (n >= 2 && seq[0] == '[') {
    if (seq[1] == 'A') return KEY_UP;
    if (seq[1] == 'B') return KEY_DOWN;
    if (seq[1] == 'C') return KEY_RIGHT;
    if (seq[1] == 'D') return KEY_LEFT;
  }
  return KEY_ESC;
}
