#include "tui.h"
#include "sim.h"
#include "states.h"
#include "term.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

/* Screen lines are built, then written. 200 is enough for the place table. */
#define LINES 220
#define LINEW 240

static int rows = 24, cols = 80;

static void clip(char *s) {
  int n = 0, i = 0;
  /* Count visible columns, skipping CSI colour sequences. */
  while (s[i] && n < cols) {
    if (s[i] == '\033') {
      while (s[i] && s[i] != 'm') i++;
      if (s[i]) i++;
      continue;
    }
    i++;
    n++;
  }
  s[i] = 0;
}

static const char *COL[EA_PARTIES] = { "\033[34m", "\033[31m", "\033[33m" };

static void add(char lines[][LINEW], int *n, const char *s) {
  if (*n >= LINES) return;
  snprintf(lines[*n], LINEW, "%s", s);
  clip(lines[*n]);
  (*n)++;
}

static void paint(char lines[][LINEW], int n) {
  int i;
  fputs("\033[H\033[2J", stdout);
  for (i = 0; i < n && i < rows; i++) {
    fputs("\033[0m", stdout);
    fputs(lines[i], stdout);
    if (i + 1 < n && i + 1 < rows) fputc('\n', stdout);
  }
  fflush(stdout);
}

static const char *sys_label(System s) {
  switch (s) {
    case SYS_FPTP: return "First past the post";
    case SYS_PR: return "Proportional";
    case SYS_MMP: return "MMP (statewide here)";
    case SYS_PARALLEL: return "Parallel (statewide here)";
    default: return "Winner-take-all";
  }
}

static void bump_swing(Config *c, int party, double by) {
  double v = c->swing[party] + by;
  if (v > 50) v = 50;
  if (v < -50) v = -50;
  /* land on tenths so 0.5 steps do not drift */
  c->swing[party] = ((int)(v * 10 + (v >= 0 ? 0.5 : -0.5))) / 10.0;
}

static int menu(Config *c) {
  enum { CH, SYS, FM, SIZE, MENE, EXP, THR, SWING, RUN, QUIT, NITEM };
  int sel = 0, on_swing = 0, party = 0, scroll = 0;
  char lines[LINES][LINEW];
  char buf[LINEW];
  for (;;) {
    int n = 0, i, key, shown;
    const char *items[NITEM];
    char detail[NITEM][80];
    items[CH] = "Chamber";
    items[SYS] = "System";
    items[FM] = "Formula";
    items[SIZE] = "House size";
    items[MENE] = "Maine & Nebraska";
    items[EXP] = "Expanded places";
    items[THR] = "Threshold";
    items[SWING] = "Party swing";
    items[RUN] = "Run election";
    items[QUIT] = "Quit";
    snprintf(detail[CH], sizeof detail[CH], "%s", chamber_name(c->chamber));
    snprintf(detail[SYS], sizeof detail[SYS], "%s", sys_label(c->system));
    snprintf(detail[FM], sizeof detail[FM], "%s", c->system == SYS_PR ? formula_name(c->formula) : "—");
    snprintf(detail[SIZE], sizeof detail[SIZE], "%d", c->house_size);
    snprintf(detail[MENE], sizeof detail[MENE], "%s", c->mene ? "on" : "off");
    snprintf(detail[EXP], sizeof detail[EXP], "%s", c->expanded ? "on" : "off");
    snprintf(detail[THR], sizeof detail[THR], "%.1f%%", c->threshold);
    snprintf(detail[SWING], sizeof detail[SWING], "D %+.1f  R %+.1f  O %+.1f", c->swing[0], c->swing[1], c->swing[2]);
    detail[RUN][0] = 0;
    detail[QUIT][0] = 0;

    term_size(&rows, &cols);
    if (on_swing) {
      add(lines, &n, " ELECTORAL ABOMINATION");
      add(lines, &n, " Party swing, in points. Left and right change it. [ ] jump by 5.");
      add(lines, &n, "");
      for (i = 0; i < EA_PARTIES; i++) {
        int bar = (int)((c->swing[i] + 50) / 100.0 * 20);
        if (bar < 0) bar = 0;
        if (bar > 20) bar = 20;
        snprintf(buf, sizeof buf, " %s %-12s %s%+6.1f\033[0m  [", i == party ? ">" : " ", PARTY_NAME[i], COL[i], c->swing[i]);
        {
          int b;
          char *p = buf + strlen(buf);
          for (b = 0; b < 20; b++) *p++ = b < bar ? '#' : '.';
          strcpy(p, "]");
        }
        add(lines, &n, buf);
      }
      add(lines, &n, "");
      add(lines, &n, " esc back    -50 to +50");
    } else {
      add(lines, &n, " ELECTORAL ABOMINATION");
      add(lines, &n, " terminal edition — arrows move, left and right change, enter runs");
      add(lines, &n, "");
      shown = rows - 6;
      if (shown < 4) shown = 4;
      if (sel < scroll) scroll = sel;
      if (sel >= scroll + shown) scroll = sel - shown + 1;
      for (i = scroll; i < NITEM && i < scroll + shown; i++) {
        snprintf(buf, sizeof buf, " %s %-18s %s", i == sel ? ">" : " ", items[i], detail[i]);
        add(lines, &n, buf);
      }
      add(lines, &n, "");
      add(lines, &n, " q quits");
    }
    paint(lines, n);

    key = term_key();
    if (term_resized() || key == 0) continue;
    if (key == KEY_ERR) return 1;
    if (on_swing) {
      if (key == KEY_ESC || key == 'q') on_swing = 0;
      else if (key == KEY_UP) party = (party + EA_PARTIES - 1) % EA_PARTIES;
      else if (key == KEY_DOWN) party = (party + 1) % EA_PARTIES;
      else if (key == KEY_RIGHT || key == '+' || key == '=') bump_swing(c, party, 0.5);
      else if (key == KEY_LEFT || key == '-' || key == '_') bump_swing(c, party, -0.5);
      else if (key == ']') bump_swing(c, party, 5);
      else if (key == '[') bump_swing(c, party, -5);
      continue;
    }
    if (key == 'q' || key == KEY_ESC) return 1;
    if (key == KEY_UP) sel = (sel + NITEM - 1) % NITEM;
    else if (key == KEY_DOWN || key == '\t') sel = (sel + 1) % NITEM;
    else if (key == '\r' || key == '\n') {
      if (sel == RUN) return 0;
      if (sel == QUIT) return 1;
      if (sel == SWING) on_swing = 1;
    }
    if (key == KEY_RIGHT || key == '\r' || key == '\n' || key == KEY_LEFT) {
      int dir = key == KEY_LEFT ? -1 : 1;
      if (sel == CH) c->chamber = (Chamber)((c->chamber + (dir < 0 ? 2 : 1)) % 3);
      else if (sel == SYS) c->system = (System)((c->system + (dir < 0 ? 4 : 1)) % 5);
      else if (sel == FM && (key != '\r' && key != '\n')) c->formula = (Formula)((c->formula + (dir < 0 ? 2 : 1)) % 3);
      else if (sel == SIZE && key != '\r' && key != '\n') {
        c->house_size += dir < 0 ? -1 : 1;
        if (c->house_size < 1) c->house_size = 1;
      } else if (sel == MENE && (key == KEY_LEFT || key == KEY_RIGHT || key == '\r' || key == '\n')) c->mene = !c->mene;
      else if (sel == EXP && (key == KEY_LEFT || key == KEY_RIGHT || key == '\r' || key == '\n')) c->expanded = !c->expanded;
      else if (sel == THR && key != '\r' && key != '\n') {
        c->threshold += dir < 0 ? -0.5 : 0.5;
        if (c->threshold < 0) c->threshold = 0;
        if (c->threshold > 15) c->threshold = 15;
      }
    }
  }
}

static void draw_map(char lines[][LINEW], int *n, const Result *r) {
  char cell[12][14][32];
  int maxr = 0, maxc = 0, y, x, i;
  memset(cell, 0, sizeof cell);
  for (i = 0; i < r->nrows; i++) {
    const Place *p = &PLACES[r->rows[i].index];
    int w = r->rows[i].winner;
    if (p->row < 0 || p->row >= 12 || p->col < 0 || p->col >= 14) continue;
    if (p->row > maxr) maxr = p->row;
    if (p->col > maxc) maxc = p->col;
    if (w < 0) snprintf(cell[p->row][p->col], 32, "\033[37m%s\033[0m", p->id);
    else snprintf(cell[p->row][p->col], 32, "%s%s\033[0m", COL[w], p->id);
  }
  for (y = 0; y <= maxr; y++) {
    char buf[LINEW];
    int len = 0;
    buf[0] = 0;
    for (x = 0; x <= maxc; x++) {
      const char *s = cell[y][x][0] ? cell[y][x] : "\033[90m··\033[0m";
      len += snprintf(buf + len, (size_t)(LINEW - len), " %s", s);
      if (len >= LINEW - 8) break;
    }
    add(lines, n, buf);
  }
}

static int results(const Config *c) {
  Result r;
  char err[160];
  char lines[LINES][LINEW];
  char buf[LINEW];
  int scroll = 0, k;
  if (simulate(c, &r, err, sizeof err) != 0) {
    int n = 0, key;
    add(lines, &n, " ELECTORAL ABOMINATION");
    add(lines, &n, "");
    snprintf(buf, sizeof buf, " %s", err);
    add(lines, &n, buf);
    add(lines, &n, "");
    add(lines, &n, " esc back");
    paint(lines, n);
    while ((key = term_key()) != KEY_ESC && key != 'q' && key != KEY_ERR && key != '\r')
      if (term_resized()) paint(lines, n);
    return key == KEY_ERR ? 1 : 0;
  }
  for (;;) {
    int n = 0, key, head, room, i0;
    term_size(&rows, &cols);
    add(lines, &n, " ELECTORAL ABOMINATION");
    snprintf(buf, sizeof buf, " %s, %s%s", chamber_name(c->chamber), system_name(c->system), c->system == SYS_PR ? "" : "");
    if (c->system == SYS_PR) {
      snprintf(buf, sizeof buf, " %s, pr, %s", chamber_name(c->chamber), formula_name(c->formula));
    }
    add(lines, &n, buf);
    {
      char headln[LINEW];
      snprintf(headln, sizeof headln, " ");
      for (k = 0; k < EA_PARTIES; k++) {
        char bit[40];
        snprintf(bit, sizeof bit, "%s%s %d\033[0m  ", COL[k], PARTY_SHORT[k], r.seats[k]);
        strcat(headln, bit);
      }
      if (r.winner >= 0) snprintf(headln + strlen(headln), sizeof headln - strlen(headln), "%s wins, %d needed", PARTY_NAME[r.winner], r.majority);
      else snprintf(headln + strlen(headln), sizeof headln - strlen(headln), "no majority, %s ahead, %d needed", PARTY_SHORT[r.leader], r.majority);
      add(lines, &n, headln);
    }
    if (cols >= 40 && rows >= 20) draw_map(lines, &n, &r);
    add(lines, &n, "");
    head = n;
    room = rows - head - 2;
    if (room < 3) room = 3;
    if (scroll > r.nrows - 1) scroll = r.nrows - 1;
    if (scroll < 0) scroll = 0;
    for (i0 = scroll; i0 < r.nrows && n < head + room; i0++) {
      const Place *p = &PLACES[r.rows[i0].index];
      int w = r.rows[i0].winner;
      snprintf(buf, sizeof buf, " %s%-3s\033[0m %-16.16s %5.1f %5.1f %5.1f  ", w < 0 ? "" : COL[w], p->id, p->name, r.rows[i0].share[0], r.rows[i0].share[1], r.rows[i0].share[2]);
      for (k = 0; k < EA_PARTIES; k++)
        if (r.rows[i0].seats[k]) snprintf(buf + strlen(buf), sizeof buf - strlen(buf), "%s%d ", PARTY_SHORT[k], r.rows[i0].seats[k]);
      add(lines, &n, buf);
    }
    add(lines, &n, " up/down scroll    esc back    q quit");
    paint(lines, n);
    key = term_key();
    if (key == KEY_ERR) {
      result_free(&r);
      return 1;
    }
    if (term_resized() || key == 0) continue;
    if (key == KEY_ESC) {
      result_free(&r);
      return 0;
    }
    if (key == 'q') {
      result_free(&r);
      return 1;
    }
    if (key == KEY_DOWN) scroll++;
    if (key == KEY_UP) scroll--;
  }
}

int cmd_tui(void) {
  Config c;
  if (!isatty(STDIN_FILENO) || !isatty(STDOUT_FILENO)) {
    fprintf(stderr, "ea tui needs a terminal. For a script, use: ea run\n");
    return 1;
  }
  config_default(&c);
  term_raw();
  for (;;) {
    int stop = menu(&c);
    if (stop) break;
    if (results(&c)) break;
  }
  term_restore();
  return 0;
}
