#ifndef EA_TERM_H
#define EA_TERM_H

/* Raw keyboard and a cursor-addressed screen. POSIX termios only: no ncurses. */

enum {
  KEY_ERR = -1,
  KEY_UP = 0x100,
  KEY_DOWN,
  KEY_RIGHT,
  KEY_LEFT,
  KEY_ESC = 27
};

void term_raw(void);
void term_restore(void);
void term_size(int *rows, int *cols);
int term_key(void); /* blocks; KEY_ERR on a closed stdin */
int term_resized(void); /* 1 once after SIGWINCH */

#endif
