#ifndef EA_TERM_H
#define EA_TERM_H

/* Raw keyboard and a cursor-addressed screen. POSIX termios only: no ncurses. */

enum {
  KEY_ERR = -1,
  KEY_UP = 0x100,
  KEY_DOWN,
  KEY_RIGHT,
  KEY_LEFT,
  KEY_HOME,
  KEY_END,
  KEY_PGUP,
  KEY_PGDN,
  KEY_MOUSE,
  KEY_F1 = 0x200, /* KEY_F1 + 0 .. 11 are F1 through F12 */
  KEY_ESC = 27
};

void term_raw(void);
void term_restore(void);
void term_size(int *rows, int *cols);
int term_key(void); /* blocks; KEY_ERR on a closed stdin */
int term_resized(void); /* 1 once after SIGWINCH */
/* After KEY_MOUSE: column and row are 1-based. press is 1 on a left click. */
int term_mouse(int *col, int *row, int *press);

#endif
