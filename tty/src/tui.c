#include "tui.h"
#include "sim.h"
#include "states.h"
#include "usmap.h"
#include "term.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>

/* The Terminal theme, on a real terminal: a status line, a command line in the
   left frame, an ASCII map in the right frame, and the function keys along the
   bottom. This is still the state-level model (see tty/README.md). */

#define LOGN 240
#define LOGL 200
#define HISTN 40
#define UNDO 24
#define MAXR 80
#define MAXC 240

enum { A_DEF, A_GRY, A_WHT, A_YEL, A_CYN, A_RED, A_GRN, A_KEY, A_KLAB, A_PD, A_PR, A_PO, A_RD, A_RR, A_RO, A_CUR };

static int rows = 24, cols = 80;
static int scanlines = 0, sound = 1;
static char zoom[8];
static int hover = -1;
static int follow = 1, scroll = 0;

static Config cfg;
static Config undos[UNDO];
static int undon;
static Result result;
static int have; /* 0 unknown, 1 ok, -1 failed */
static char simerr[160];

typedef struct {
  int kind; /* 0 out, 1 in, 2 err, 3 ok, 4 head */
  char text[LOGL];
} LogLine;
static LogLine logv[LOGN];
static int logn;

static char input[160];
static int inlen, incur;
static char hist[HISTN][160];
static int histn, histi;

/* place index under each screen cell, or -1 */
static short hit[MAXR][MAXC];

static const int PCOL[3] = { A_PD, A_PR, A_PO };
static const int PREV[3] = { A_RD, A_RR, A_RO };

static int shown(const Place *p) {
  if (p->kind == 2 && !cfg.expanded) return 0;
  if (cfg.chamber != CH_PRES && p->kind == 1) return 0;
  return 1;
}

static void drop_result(void) {
  if (have == 1) result_free(&result);
  have = 0;
  simerr[0] = 0;
}

static void ensure(void) {
  if (have) return;
  if (simulate(&cfg, &result, simerr, sizeof simerr) != 0) have = -1;
  else have = 1;
}

static void push_undo(void) {
  if (undon < UNDO) undos[undon++] = cfg;
  else {
    memmove(undos, undos + 1, (UNDO - 1) * sizeof undos[0]);
    undos[UNDO - 1] = cfg;
  }
}

static void addlog(int kind, const char *s) {
  if (logn == LOGN) {
    memmove(logv, logv + 1, (LOGN - 1) * sizeof logv[0]);
    logn--;
  }
  logv[logn].kind = kind;
  snprintf(logv[logn].text, LOGL, "%s", s);
  logn++;
  follow = 1;
}

static int eq(const char *a, const char *b) {
  while (*a && *b) {
    char ca = (char)tolower((unsigned char)*a);
    char cb = (char)tolower((unsigned char)*b);
    if (ca != cb) return 0;
    a++;
    b++;
  }
  return *a == 0 && *b == 0;
}

static int system_ok(Chamber ch, System s) {
  if (ch == CH_PRES) return s == SYS_WTA || s == SYS_FPTP || s == SYS_PR;
  if (ch == CH_SENATE) return s != SYS_WTA;
  return 1;
}
static int uses_list(void) {
  return cfg.system == SYS_PR || cfg.system == SYS_MMP || cfg.system == SYS_PARALLEL;
}
static int applies(const char *k) {
  if (eq(k, "size")) return cfg.chamber != CH_SENATE;
  if (eq(k, "mene")) return cfg.chamber == CH_PRES && cfg.system == SYS_WTA;
  if (eq(k, "formula") || eq(k, "threshold")) return uses_list();
  return 1;
}

static const char *chamber_title(void) {
  return cfg.chamber == CH_HOUSE ? "House" : cfg.chamber == CH_SENATE ? "Senate" : "Electoral College";
}

static const PlaceResult *prow(int index) {
  int i;
  if (have != 1) return NULL;
  for (i = 0; i < result.nrows; i++)
    if (result.rows[i].index == index) return &result.rows[i];
  return NULL;
}

static int find_place(const char *q) {
  int i, n = (int)strlen(q);
  if (!n) return -1;
  for (i = 0; i < NPLACES; i++)
    if (shown(&PLACES[i]) && eq(PLACES[i].id, q)) return i;
  for (i = 0; i < NPLACES; i++)
    if (shown(&PLACES[i]) && eq(PLACES[i].name, q)) return i;
  for (i = 0; i < NPLACES; i++) {
    if (!shown(&PLACES[i])) continue;
    if (strncasecmp(PLACES[i].name, q, (size_t)n) == 0) return i;
  }
  return -1;
}

static int party_of(const char *s) {
  int i;
  for (i = 0; i < EA_PARTIES; i++)
    if (eq(s, PARTY_ID[i]) || eq(s, PARTY_SHORT[i]) || eq(s, PARTY_NAME[i])) return i;
  return -1;
}

static void words(const char *line, char out[][80], int *nw, int cap) {
  int i = 0, n = 0;
  *nw = 0;
  while (line[i] && n < cap) {
    int k = 0;
    while (line[i] == ' ') i++;
    if (!line[i]) break;
    if (line[i] == '"' || line[i] == '\'') {
      char q = line[i++];
      while (line[i] && line[i] != q && k < 79) out[n][k++] = line[i++];
      if (line[i] == q) i++;
    } else {
      while (line[i] && line[i] != ' ' && k < 79) out[n][k++] = line[i++];
    }
    out[n][k] = 0;
    n++;
  }
  *nw = n;
}

static char block_of(const PlaceResult *pr) {
  double top = -1, second = -1, m;
  int i;
  if (!pr || pr->winner < 0) return ':';
  for (i = 0; i < 3; i++) {
    if (pr->share[i] > top) { second = top; top = pr->share[i]; }
    else if (pr->share[i] > second) second = pr->share[i];
  }
  m = (top - (second < 0 ? 0 : second)) / 100.0;
  if (m >= 0.20) return '#';
  if (m >= 0.10) return '%';
  if (m >= 0.05) return '+';
  return ':';
}

static void margin_of(const PlaceResult *pr, int *party, double *pts) {
  double top = -1, second = -1;
  int i, j = -1;
  *party = -1;
  *pts = 0;
  if (!pr) return;
  for (i = 0; i < 3; i++) {
    if (pr->share[i] > top) { second = top; top = pr->share[i]; j = i; }
    else if (pr->share[i] > second) second = pr->share[i];
  }
  *party = pr->winner >= 0 ? pr->winner : j;
  *pts = top - (second < 0 ? 0 : second);
}

/* ---------- commands (the same words as the Terminal theme) ---------- */

static void cmd_show(void) {
  char b[LOGL];
  addlog(4, "Current settings:");
  snprintf(b, sizeof b, "chamber = %s", chamber_name(cfg.chamber));
  addlog(0, b);
  snprintf(b, sizeof b, "    # %s", chamber_title());
  addlog(0, b);
  if (applies("size")) {
    snprintf(b, sizeof b, "size = %d", cfg.house_size);
    addlog(0, b);
  }
  snprintf(b, sizeof b, "system = %s", system_name(cfg.system));
  addlog(0, b);
  if (applies("mene")) {
    snprintf(b, sizeof b, "mene = %s", cfg.mene ? "on" : "off");
    addlog(0, b);
  }
  if (applies("formula")) {
    snprintf(b, sizeof b, "formula = %s", formula_name(cfg.formula));
    addlog(0, b);
  }
  if (applies("threshold")) {
    snprintf(b, sizeof b, "threshold = %.1f", cfg.threshold);
    addlog(0, b);
  }
  snprintf(b, sizeof b, "expanded = %s", cfg.expanded ? "on" : "off");
  addlog(0, b);
}

static void cmd_set(const char *k, const char *v) {
  Config next;
  if (!k || !k[0]) {
    addlog(2, "set needs a setting: chamber, size, system, mene, formula, threshold, expanded");
    return;
  }
  if (!eq(k, "chamber") && !eq(k, "size") && !eq(k, "system") && !eq(k, "mene") && !eq(k, "formula") && !eq(k, "threshold") && !eq(k, "expanded")) {
    addlog(2, "no such setting");
    return;
  }
  if (!applies(k)) {
    char b[LOGL];
    snprintf(b, sizeof b, "%s doesn't apply to these settings", k);
    addlog(2, b);
    return;
  }
  next = cfg;
  if (eq(k, "chamber")) {
    Chamber ch;
    if (chamber_from(v, &ch) != 0) { addlog(2, "chamber: president | house | senate"); return; }
    next.chamber = ch;
    if (!system_ok(ch, next.system)) next.system = ch == CH_PRES ? SYS_WTA : SYS_FPTP;
  } else if (eq(k, "size")) {
    int n = atoi(v ? v : "");
    if (n < 1 || n > 100000) { addlog(2, "size is a number from 1 to 100000"); return; }
    next.house_size = n;
  } else if (eq(k, "system")) {
    System s;
    if (!v || system_from(v, &s) != 0 || !system_ok(cfg.chamber, s)) {
      addlog(2, cfg.chamber == CH_PRES ? "system: wta | fptp | pr" : cfg.chamber == CH_SENATE ? "system: fptp | pr | mmp | parallel" : "system: fptp | pr | mmp | parallel | wta");
      return;
    }
    next.system = s;
  } else if (eq(k, "mene")) {
    if (!v || (!eq(v, "on") && !eq(v, "off"))) { addlog(2, "mene: on | off"); return; }
    next.mene = eq(v, "on");
  } else if (eq(k, "formula")) {
    Formula f;
    if (!v || formula_from(v, &f) != 0) { addlog(2, "formula: dhondt | sainte-lague | hare"); return; }
    next.formula = f;
  } else if (eq(k, "threshold")) {
    double n = v ? strtod(v, NULL) : -1;
    if (n < 0 || n > 10) { addlog(2, "threshold: expected a number from 0 to 10"); return; }
    next.threshold = ((int)(n * 2 + 0.5)) / 2.0;
  } else if (eq(k, "expanded")) {
    if (!v || (!eq(v, "on") && !eq(v, "off"))) { addlog(2, "expanded: on | off"); return; }
    next.expanded = eq(v, "on");
    zoom[0] = 0;
  }
  push_undo();
  cfg = next;
  drop_result();
  {
    char b[LOGL];
    snprintf(b, sizeof b, "%s = %s", k, v ? v : "");
    addlog(3, b);
  }
}

static void cmd_parties(void) {
  int i;
  char b[LOGL];
  addlog(4, "Parties:");
  for (i = 0; i < EA_PARTIES; i++) {
    snprintf(b, sizeof b, "  %-4s %s (%s)  swing %+.1f", PARTY_ID[i], PARTY_NAME[i], PARTY_SHORT[i], cfg.swing[i]);
    addlog(0, b);
  }
}

static void cmd_party(char w[][80], int nw) {
  int p;
  double n;
  char b[LOGL];
  if (nw < 2) { addlog(2, "party <id> swing <-50..50>"); return; }
  p = party_of(w[1]);
  if (p < 0) { addlog(2, "no such party (type parties for the list)"); return; }
  if (nw == 2) {
    snprintf(b, sizeof b, "%s  %s (%s)  swing %+.1f", PARTY_ID[p], PARTY_NAME[p], PARTY_SHORT[p], cfg.swing[p]);
    addlog(0, b);
    return;
  }
  if (!eq(w[2], "swing") || nw < 4) { addlog(2, "party <id> swing <-50..50>"); return; }
  n = strtod(w[3], NULL);
  if (n < -50 || n > 50) { addlog(2, "swing is -50 to 50"); return; }
  push_undo();
  cfg.swing[p] = ((int)(n * 10 + (n >= 0 ? 0.5 : -0.5))) / 10.0;
  drop_result();
  snprintf(b, sizeof b, "%s.swing = %.1f", PARTY_ID[p], cfg.swing[p]);
  addlog(3, b);
}

static void cmd_results(void) {
  int i, order[3], n = 0, j;
  char b[LOGL];
  ensure();
  if (have != 1) { addlog(2, simerr[0] ? simerr : "could not run"); return; }
  snprintf(b, sizeof b, "%s - %d needed", chamber_title(), result.majority);
  addlog(4, b);
  for (i = 0; i < EA_PARTIES; i++)
    if (result.seats[i] > 0 || result.votes[i] >= 0.5) order[n++] = i;
  for (i = 0; i < n; i++)
    for (j = i + 1; j < n; j++)
      if (result.seats[order[j]] > result.seats[order[i]]) { int t = order[i]; order[i] = order[j]; order[j] = t; }
  for (i = 0; i < n; i++) {
    int p = order[i];
    int w = 12, k = result.total > 0 ? (result.seats[p] * w) / result.total : 0;
    char bar[16];
    int t;
    if (k > w) k = w;
    for (t = 0; t < w; t++) bar[t] = t < k ? '#' : '.';
    bar[w] = 0;
    snprintf(b, sizeof b, "  %-4s [%s] %d%s", PARTY_SHORT[p], bar, result.seats[p], result.seats[p] >= result.majority ? " *" : "");
    addlog(0, b);
    snprintf(b, sizeof b, "        %s - %.1f%%", PARTY_NAME[p], result.votes[p]);
    addlog(0, b);
  }
}

static void cmd_state(const char *q) {
  int id, p;
  double pts;
  const PlaceResult *pr;
  char b[LOGL];
  ensure();
  id = find_place(q ? q : "");
  if (id < 0) {
    snprintf(b, sizeof b, "%s: no such place", q && q[0] ? q : "");
    addlog(2, b);
    return;
  }
  pr = prow(id);
  snprintf(b, sizeof b, "%s - %s - %d seats", PLACES[id].id, PLACES[id].name, pr ? pr->total : 0);
  addlog(4, b);
  if (!pr) return;
  for (p = 0; p < EA_PARTIES; p++) {
    int w = 12, k = (int)(pr->share[p] / 100.0 * w + 0.5);
    char bar[16];
    int t;
    if (k < 0) k = 0;
    if (k > w) k = w;
    for (t = 0; t < w; t++) bar[t] = t < k ? '#' : '.';
    bar[w] = 0;
    snprintf(b, sizeof b, "  %-4s [%s] %.1f%%  %s", PARTY_SHORT[p], bar, pr->share[p], pr->seats[p] ? "" : "");
    if (pr->seats[p]) snprintf(b + strlen(b), sizeof b - strlen(b), "[%d]", pr->seats[p]);
    addlog(0, b);
  }
  margin_of(pr, &p, &pts);
  snprintf(b, sizeof b, "  %s +%.1f", p >= 0 ? PARTY_SHORT[p] : "-", pts);
  addlog(3, b);
}

static void cmd_canvass(const char *by) {
  int idx[NPLACES], n = 0, i, j;
  addlog(4, "Place  Winner Margin Seats Name");
  ensure();
  if (have != 1) { addlog(2, simerr[0] ? simerr : "could not run"); return; }
  for (i = 0; i < result.nrows; i++) idx[n++] = i;
  if (by && eq(by, "margin")) {
    for (i = 0; i < n; i++)
      for (j = i + 1; j < n; j++) {
        int pa, pb; double aa, bb;
        margin_of(&result.rows[idx[i]], &pa, &aa);
        margin_of(&result.rows[idx[j]], &pb, &bb);
        if (aa > bb) { int t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
      }
  } else if (by && eq(by, "seats")) {
    for (i = 0; i < n; i++)
      for (j = i + 1; j < n; j++)
        if (result.rows[idx[j]].total > result.rows[idx[i]].total) { int t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
  }
  for (i = 0; i < n; i++) {
    const PlaceResult *pr = &result.rows[idx[i]];
    const Place *pl = &PLACES[pr->index];
    int p; double pts;
    char b[LOGL];
    margin_of(pr, &p, &pts);
    snprintf(b, sizeof b, "  %-4s %-5s +%-5.1f %-4d %s", pl->id, p >= 0 ? PARTY_SHORT[p] : "-", pts, pr->total, pl->name);
    addlog(0, b);
  }
}

static void run_line(const char *raw) {
  char w[8][80];
  int nw = 0;
  char joined[120];
  words(raw, w, &nw, 8);
  if (!nw) return;
  addlog(1, raw);
  if (eq(w[0], "help") || eq(w[0], "?")) {
    addlog(4, "Commands:");
    addlog(0, "  show");
    addlog(0, "      list every setting and its value");
    addlog(0, "  get <setting> / set <setting> <value>");
    addlog(0, "      chamber, size, system, mene, formula, threshold, expanded");
    addlog(0, "  parties");
    addlog(0, "      list the parties");
    addlog(0, "  party <id> swing <-50..50>");
    addlog(0, "      move a party's vote by so many points nationwide");
    addlog(0, "  results");
    addlog(0, "      seats per party, with the majority line");
    addlog(0, "  state <id>");
    addlog(0, "      a place's votes and seats");
    addlog(0, "  canvass [margin|seats]");
    addlog(0, "      every place: winner, margin and seats");
    addlog(0, "  zoom <id> / zoom out");
    addlog(0, "      zoom the map to a place, or back out to the whole map");
    addlog(0, "  resim / undo / reset");
    addlog(0, "      run again, undo the last change, or reset all");
    addlog(0, "  clear / history");
    addlog(0, "      clear the screen, or list what you typed");
    addlog(0, "  scanlines on|off / sound on|off");
    addlog(0, "      scanlines over the terminal, and the key click");
    addlog(0, "  theme");
    addlog(0, "      theme on its own lists them; theme ballot leaves the terminal");
    addlog(0, "  about / quit");
    addlog(0, "Settings: chamber, size, system, mene, formula, threshold, expanded");
    return;
  }
  if (eq(w[0], "show") || eq(w[0], "ls")) { if (nw > 1 && eq(w[1], "parties")) cmd_parties(); else cmd_show(); return; }
  if (eq(w[0], "get")) {
    char b[LOGL];
    if (nw < 2) { addlog(2, "get <setting>"); return; }
    if (eq(w[1], "chamber")) {
      snprintf(b, sizeof b, "chamber = %s", chamber_name(cfg.chamber));
      addlog(0, b);
      snprintf(b, sizeof b, "    # %s", chamber_title());
      addlog(0, b);
      return;
    } else if (eq(w[1], "size")) snprintf(b, sizeof b, "size = %d", cfg.house_size);
    else if (eq(w[1], "system")) snprintf(b, sizeof b, "system = %s", system_name(cfg.system));
    else if (eq(w[1], "mene")) snprintf(b, sizeof b, "mene = %s", cfg.mene ? "on" : "off");
    else if (eq(w[1], "formula")) snprintf(b, sizeof b, "formula = %s", formula_name(cfg.formula));
    else if (eq(w[1], "threshold")) snprintf(b, sizeof b, "threshold = %.1f", cfg.threshold);
    else if (eq(w[1], "expanded")) snprintf(b, sizeof b, "expanded = %s", cfg.expanded ? "on" : "off");
    else { addlog(2, "no such setting"); return; }
    addlog(0, b);
    return;
  }
  if (eq(w[0], "set")) { cmd_set(nw > 1 ? w[1] : "", nw > 2 ? w[2] : ""); return; }
  if (eq(w[0], "parties")) { cmd_parties(); return; }
  if (eq(w[0], "party")) { cmd_party(w, nw); return; }
  if (eq(w[0], "results") || eq(w[0], "tally")) { cmd_results(); return; }
  if (eq(w[0], "state") || eq(w[0], "place")) {
    joined[0] = 0;
    if (nw > 1) snprintf(joined, sizeof joined, "%s", w[1]);
    if (nw > 2) snprintf(joined + strlen(joined), sizeof joined - strlen(joined), " %s", w[2]);
    cmd_state(joined);
    return;
  }
  if (eq(w[0], "canvass")) { cmd_canvass(nw > 1 ? w[1] : ""); return; }
  if (eq(w[0], "zoom")) {
    if (nw < 2 || eq(w[1], "out") || eq(w[1], "us") || eq(w[1], "all")) {
      zoom[0] = 0;
      addlog(3, "Map: the whole map");
      return;
    }
    {
      int id = find_place(w[1]);
      char b[LOGL];
      if (id < 0) {
        snprintf(b, sizeof b, "%s: no such place", w[1]);
        addlog(2, b);
        return;
      }
      snprintf(zoom, sizeof zoom, "%s", PLACES[id].id);
      snprintf(b, sizeof b, "Map: %s", PLACES[id].name);
      addlog(3, b);
    }
    return;
  }
  if (eq(w[0], "resim")) { drop_result(); ensure(); addlog(3, "Resimulated"); return; }
  if (eq(w[0], "undo")) {
    if (!undon) { addlog(2, "nothing to undo"); return; }
    cfg = undos[--undon];
    drop_result();
    addlog(3, "Undo");
    return;
  }
  if (eq(w[0], "reset")) {
    push_undo();
    config_default(&cfg);
    zoom[0] = 0;
    drop_result();
    addlog(3, "Reset all");
    return;
  }
  if (eq(w[0], "clear") || eq(w[0], "cls")) { logn = 0; return; }
  if (eq(w[0], "history")) {
    int i;
    char b[LOGL];
    for (i = 0; i < histn; i++) { snprintf(b, sizeof b, "  %3d  %.160s", i + 1, hist[i]); addlog(0, b); }
    return;
  }
  if (eq(w[0], "scanlines")) {
    if (nw < 2 || (!eq(w[1], "on") && !eq(w[1], "off"))) { addlog(0, scanlines ? "scanlines = on" : "scanlines = off"); return; }
    scanlines = eq(w[1], "on");
    addlog(3, scanlines ? "scanlines = on" : "scanlines = off");
    return;
  }
  if (eq(w[0], "sound")) {
    if (nw < 2 || (!eq(w[1], "on") && !eq(w[1], "off"))) { addlog(0, sound ? "sound = on" : "sound = off"); return; }
    sound = eq(w[1], "on");
    addlog(3, sound ? "sound = on" : "sound = off");
    return;
  }
  if (eq(w[0], "theme")) {
    if (nw > 1 && eq(w[1], "ballot")) { addlog(3, "Leaving the terminal."); return; }
    addlog(4, "Themes:");
    addlog(0, "  terminal       this program");
    addlog(0, "  ballot         leave the terminal");
    return;
  }
  if (eq(w[0], "about")) {
    addlog(4, "About");
    addlog(0, "A place's seats follow its statewide vote. Winner-take-all,");
    addlog(0, "first past the post, MMP and parallel give those seats to");
    addlog(0, "whoever is ahead. Proportional representation splits them.");
    addlog(0, "There are no precincts in this program.");
    return;
  }
  if (eq(w[0], "quit") || eq(w[0], "exit") || eq(w[0], "q")) { addlog(3, "Leaving the terminal."); return; }
  {
    char b[LOGL];
    snprintf(b, sizeof b, "unknown command %.79s  (try help)", w[0]);
    addlog(2, b);
  }
}

static int leaving(const char *raw) {
  char w[4][80];
  int nw = 0;
  words(raw, w, &nw, 4);
  if (!nw) return 0;
  if (eq(w[0], "quit") || eq(w[0], "exit") || eq(w[0], "q")) return 1;
  if (eq(w[0], "theme") && nw > 1 && eq(w[1], "ballot")) return 1;
  return 0;
}

/* ---------- screen ---------- */

typedef struct { unsigned char ch, attr; } Cell;
static Cell scr[MAXR][MAXC];

static void cls(void) {
  int r, c;
  for (r = 0; r < rows && r < MAXR; r++)
    for (c = 0; c < cols && c < MAXC; c++) { scr[r][c].ch = ' '; scr[r][c].attr = A_DEF; }
}

static void pc(int r, int c, char ch, int attr) {
  if (r < 0 || c < 0 || r >= rows || c >= cols || r >= MAXR || c >= MAXC) return;
  scr[r][c].ch = (unsigned char)ch;
  scr[r][c].attr = (unsigned char)attr;
}
static void ps(int r, int c, const char *s, int attr, int maxw) {
  while (*s && maxw > 0) { pc(r, c++, *s++, attr); maxw--; }
}

static const char *ansi(int a) {
  switch (a) {
    case A_GRY: return "\033[37m";
    case A_WHT: return "\033[97m";
    case A_YEL: return "\033[93m";
    case A_CYN: return "\033[96m";
    case A_RED: return "\033[91m";
    case A_GRN: return "\033[92m";
    case A_KEY: return "\033[30;46m";
    case A_KLAB: return "\033[97;40m";
    case A_PD: return "\033[94m";
    case A_PR: return "\033[91m";
    case A_PO: return "\033[93m";
    case A_RD: return "\033[30;104m";
    case A_RR: return "\033[30;101m";
    case A_RO: return "\033[30;103m";
    case A_CUR: return "\033[30;107m";
    default: return "\033[97m";
  }
}

static void flush_scr(void) {
  int r, c;
  int cur = -1;
  fputs("\033[H", stdout);
  for (r = 0; r < rows && r < MAXR; r++) {
    int stripe = scanlines && r > 0 && r < rows - 1 && (r % 2);
    if (stripe) fputs("\033[48;5;233m", stdout);
    cur = -1;
    for (c = 0; c < cols && c < MAXC; c++) {
      int a = scr[r][c].attr;
      if (a != cur) { fputs(a == A_DEF && stripe ? "\033[97m" : ansi(a), stdout); cur = a; }
      fputc(scr[r][c].ch ? scr[r][c].ch : ' ', stdout);
    }
    fputs("\033[0m", stdout);
    if (r + 1 < rows) fputc('\n', stdout);
  }
  fflush(stdout);
}

static void rule(int r, int c, int w, const char *title) {
  int i, head = 0;
  int tlen = title ? (int)strlen(title) : 0;
  if (w < 2) return;
  if (title && tlen && w > tlen + 6) {
    char buf[96];
    snprintf(buf, sizeof buf, "+-[ %.80s ]", title);
    head = (int)strlen(buf);
    if (head > w - 1) head = w - 1;
    ps(r, c, buf, A_WHT, head);
  } else {
    pc(r, c, '+', A_WHT);
    head = 1;
  }
  for (i = c + head; i < c + w - 1; i++) pc(r, i, '-', A_GRY);
  pc(r, c + w - 1, '+', A_GRY);
}

static void bars(int r, int c, int w) {
  pc(r, c, '|', A_GRY);
  if (w > 1) pc(r, c + w - 1, '|', A_GRY);
}

static void paint_status(void) {
  char left[200], bit[40];
  int i, order[3], n = 0, j, pos = 0;
  const char *need;
  ensure();
  ps(0, 0, "Electoral Abomination", A_WHT, cols);
  pos = 22;
  if (pos < cols) { pc(0, pos++, ' ', A_GRY); ps(0, pos, chamber_title(), A_GRY, cols - pos); pos += (int)strlen(chamber_title()); }
  if (have == 1) {
    for (i = 0; i < EA_PARTIES; i++) if (result.seats[i] > 0) order[n++] = i;
    for (i = 0; i < n; i++)
      for (j = i + 1; j < n; j++)
        if (result.seats[order[j]] > result.seats[order[i]]) { int t = order[i]; order[i] = order[j]; order[j] = t; }
    for (i = 0; i < n && i < 6; i++) {
      int p = order[i];
      snprintf(bit, sizeof bit, " %s %d%s", PARTY_SHORT[p], result.seats[p], result.seats[p] >= result.majority ? " *" : "");
      if (pos + (int)strlen(bit) < cols - 14) { ps(0, pos, bit, PCOL[p], cols - pos); pos += (int)strlen(bit); }
    }
  }
  snprintf(left, sizeof left, "%d needed", have == 1 ? result.majority : 0);
  need = left;
  if ((int)strlen(need) < cols) ps(0, cols - (int)strlen(need), need, A_GRY, (int)strlen(need));
}

static short us_place[USMAP_N + 1];
static int us_bound;

static void us_bind(void) {
  int k, i;
  if (us_bound) return;
  us_bound = 1;
  us_place[0] = -1;
  for (k = 1; k <= USMAP_N; k++) {
    us_place[k] = -1;
    for (i = 0; i < NPLACES; i++)
      if (eq(PLACES[i].id, USMAP_ID[k])) { us_place[k] = (short)i; break; }
  }
}

static int us_byte(int place) {
  int k;
  for (k = 1; k <= USMAP_N; k++)
    if (us_place[k] == (short)place) return k;
  return 0;
}

/* Draw the Albers state raster into a rectangle. only limits it to one state (a zoom). */
static void blit_us(int r0, int c0, int h, int w, int sr0, int sc0, int sh, int sw, int only) {
  int dw, dh, ox, oy, rr, cc, k;
  int seen[USMAP_N + 1];
  double s;
  if (h < 1 || w < 1 || sh < 1 || sw < 1) return;
  memset(seen, 0, sizeof seen);
  s = (double)w / (double)sw;
  if ((double)h / (double)sh < s) s = (double)h / (double)sh;
  dw = (int)(sw * s);
  dh = (int)(sh * s);
  if (dw < 1) dw = 1;
  if (dh < 1) dh = 1;
  if (dw > w) dw = w;
  if (dh > h) dh = h;
  ox = c0 + (w - dw) / 2;
  oy = r0 + (h - dh) / 2;
  for (rr = 0; rr < dh; rr++) {
    int sr = sr0 + rr * sh / dh;
    if (sr < 0) sr = 0;
    if (sr >= USMAP_H) sr = USMAP_H - 1;
    for (cc = 0; cc < dw; cc++) {
      int sc = sc0 + cc * sw / dw;
      int byte, place, attr;
      const PlaceResult *pr;
      if (sc < 0) sc = 0;
      if (sc >= USMAP_W) sc = USMAP_W - 1;
      byte = USMAP[sr * USMAP_W + sc];
      if (!byte || (only && byte != only)) continue;
      place = us_place[byte];
      if (place < 0 || !shown(&PLACES[place])) continue;
      pr = prow(place);
      attr = pr && pr->winner >= 0 ? PCOL[pr->winner] : A_GRY;
      pc(oy + rr, ox + cc, block_of(pr), attr);
      if (oy + rr >= 0 && ox + cc >= 0 && oy + rr < MAXR && ox + cc < MAXC)
        hit[oy + rr][ox + cc] = (short)place;
      if (byte <= USMAP_N) seen[byte]++;
    }
  }
  for (k = 1; k <= USMAP_N; k++) {
    int place, lr, lc, rev;
    const PlaceResult *pr;
    if (only && k != only) continue;
    place = us_place[k];
    if (place < 0 || !shown(&PLACES[place])) continue;
    if (USMAP_LABR[k] < sr0 || USMAP_LABR[k] >= sr0 + sh) continue;
    if (USMAP_LABC[k] < sc0 || USMAP_LABC[k] >= sc0 + sw) continue;
    lr = oy + (USMAP_LABR[k] - sr0) * dh / sh;
    lc = ox + (USMAP_LABC[k] - sc0) * dw / sw;
    if (lr < r0 || lc < c0 || lr >= r0 + h || lc + 1 >= c0 + w) continue;
    if (lr < 0 || lc < 0 || lr >= rows || lc + 1 >= cols || lr >= MAXR || lc + 1 >= MAXC) continue;
    pr = prow(place);
    rev = pr && pr->winner >= 0 ? PREV[pr->winner] : A_GRY;
    if (seen[k] < 2) {
      int attr = pr && pr->winner >= 0 ? PCOL[pr->winner] : A_GRY;
      pc(lr, lc, block_of(pr), attr);
      pc(lr, lc + 1, block_of(pr), attr);
      hit[lr][lc] = hit[lr][lc + 1] = (short)place;
    }
    if (seen[k] < 2 || (hit[lr][lc] == place && hit[lr][lc + 1] == place)) {
      pc(lr, lc, PLACES[place].id[0], rev);
      if (PLACES[place].id[1]) pc(lr, lc + 1, PLACES[place].id[1], rev);
    }
  }
}

/* 1 if this place is on the state atlas (or the whole map was drawn). */
static int paint_usmap(int r0, int c0, int h, int w, int zi) {
  int byte, r, c, minr, maxr, minc, maxc;
  us_bind();
  if (zi < 0) {
    blit_us(r0, c0, h, w, 0, 0, USMAP_H, USMAP_W, 0);
    return 1;
  }
  byte = us_byte(zi);
  if (!byte) return 0;
  minr = USMAP_H;
  maxr = 0;
  minc = USMAP_W;
  maxc = 0;
  for (r = 0; r < USMAP_H; r++) {
    for (c = 0; c < USMAP_W; c++) {
      if (USMAP[r * USMAP_W + c] != byte) continue;
      if (r < minr) minr = r;
      if (r > maxr) maxr = r;
      if (c < minc) minc = c;
      if (c > maxc) maxc = c;
    }
  }
  if (maxr < minr) return 0;
  if (minr > 0) minr--;
  if (minc > 0) minc--;
  if (maxr + 1 < USMAP_H) maxr++;
  if (maxc + 1 < USMAP_W) maxc++;
  blit_us(r0, c0, h, w, minr, minc, maxr - minr + 1, maxc - minc + 1, byte);
  return 1;
}

static void paint_map(int r0, int c0, int h, int w) {
  int maxr = 0, maxc = 0, i, inner_w, inner_h;
  int zi = zoom[0] ? find_place(zoom) : -1;
  const char *title;
  char legend[] = "# >=20  % >=10  + >=5  : <5 points";
  if (h < 3 || w < 4) return;
  title = zi >= 0 ? PLACES[zi].name : "Map";
  rule(r0, c0, w, title);
  for (i = 1; i < h - 1; i++) bars(r0 + i, c0, w);
  rule(r0 + h - 1, c0, w, NULL);
  inner_w = w - 2;
  inner_h = h - 2;
  if (inner_h < 2 || inner_w < 2) return;
  /* legend and the place under the pointer sit on the last two inner rows */
  ps(r0 + h - 3, c0 + 1, legend, A_GRY, inner_w);
  if (hover >= 0 && shown(&PLACES[hover])) {
    const PlaceResult *pr = prow(hover);
    int p; double pts;
    char b[120];
    margin_of(pr, &p, &pts);
    if (pr) snprintf(b, sizeof b, "%s %s: %s +%.1f  (%d)", PLACES[hover].id, PLACES[hover].name, p >= 0 ? PARTY_SHORT[p] : "-", pts, pr->total);
    else snprintf(b, sizeof b, "%s %s", PLACES[hover].id, PLACES[hover].name);
    ps(r0 + h - 2, c0 + 1, b, A_WHT, inner_w);
  } else {
    ps(r0 + h - 2, c0 + 1, "Point at a place to read it; click to look it up.", A_WHT, inner_w);
  }
  inner_h -= 2;
  /* The terminal theme draws state shapes. Expanded places are not in that atlas, so they keep the cartogram. */
  if (!cfg.expanded && paint_usmap(r0 + 1, c0 + 1, inner_h, inner_w, zi)) return;
  if (zi >= 0) {
    const PlaceResult *pr = prow(zi);
    char ch = block_of(pr);
    int attr = pr && pr->winner >= 0 ? PCOL[pr->winner] : A_GRY;
    int rr, cc, midr = r0 + 1 + inner_h / 2, midc;
    char lab[16];
    for (rr = 0; rr < inner_h; rr++)
      for (cc = 0; cc < inner_w; cc++) {
        pc(r0 + 1 + rr, c0 + 1 + cc, ch, attr);
        if (r0 + 1 + rr < MAXR && c0 + 1 + cc < MAXC) hit[r0 + 1 + rr][c0 + 1 + cc] = (short)zi;
      }
    snprintf(lab, sizeof lab, " %s ", PLACES[zi].id);
    midc = c0 + 1 + inner_w / 2 - (int)strlen(lab) / 2;
    ps(midr, midc, lab, pr && pr->winner >= 0 ? PREV[pr->winner] : A_GRY, inner_w);
    return;
  }
  for (i = 0; i < NPLACES; i++) {
    if (!shown(&PLACES[i])) continue;
    if (PLACES[i].row > maxr) maxr = PLACES[i].row;
    if (PLACES[i].col > maxc) maxc = PLACES[i].col;
  }
  {
    int cw = inner_w / (maxc + 1);
    int ch = inner_h / (maxr + 1);
    if (cw < 2) cw = 2;
    if (ch < 1) ch = 1;
    for (i = 0; i < NPLACES; i++) {
      const Place *pl = &PLACES[i];
      const PlaceResult *pr;
      char chb;
      int attr, rr, cc, cr, cc0;
      if (!shown(pl)) continue;
      pr = prow(i);
      chb = block_of(pr);
      attr = pr && pr->winner >= 0 ? PCOL[pr->winner] : A_GRY;
      cr = r0 + 1 + pl->row * ch;
      cc0 = c0 + 1 + pl->col * cw;
      for (rr = 0; rr < ch; rr++)
        for (cc = 0; cc < cw && cc0 + cc < c0 + 1 + inner_w && cr + rr < r0 + 1 + inner_h; cc++) {
          pc(cr + rr, cc0 + cc, chb, attr);
          if (cr + rr < MAXR && cc0 + cc < MAXC) hit[cr + rr][cc0 + cc] = (short)i;
        }
      if (cw >= 2) {
        int lr = cr + ch / 2;
        int lc = cc0 + (cw > 2 ? (cw - 2) / 2 : 0);
        int rev = pr && pr->winner >= 0 ? PREV[pr->winner] : A_GRY;
        if (lr < r0 + 1 + inner_h) {
          pc(lr, lc, pl->id[0], rev);
          if (pl->id[1] && lc + 1 < cc0 + cw) pc(lr, lc + 1, pl->id[1], rev);
        }
      }
    }
  }
}

static int log_kind_attr(int k) {
  if (k == 2) return A_RED;
  if (k == 3) return A_GRN;
  if (k == 4) return A_YEL;
  return A_WHT;
}

static void paint_cli(int r0, int c0, int h, int w) {
  int inner_h, inner_w, i, row;
  if (h < 3 || w < 4) return;
  rule(r0, c0, w, "tty1");
  for (i = 1; i < h - 1; i++) bars(r0 + i, c0, w);
  rule(r0 + h - 1, c0, w, NULL);
  inner_h = h - 2;
  inner_w = w - 2;
  if (inner_h < 1) return;
  /* last inner row is the prompt; long lines wrap, as they do in the theme */
  {
    struct { short li, off; } vis[LOGN * 4];
    int room = inner_h - 1;
    int vis_n = 0, li, off;
    if (room < 1) room = 1;
    for (li = 0; li < logn && vis_n < (int)(sizeof vis / sizeof vis[0]); li++) {
      int len = (int)strlen(logv[li].text);
      int pre = logv[li].kind == 1 ? 4 : 0;
      int width = inner_w - pre;
      if (width < 8) width = inner_w > 1 ? inner_w : 1;
      if (len == 0) {
        vis[vis_n].li = (short)li;
        vis[vis_n].off = 0;
        vis_n++;
        continue;
      }
      for (off = 0; off < len && vis_n < (int)(sizeof vis / sizeof vis[0]); off += width) {
        vis[vis_n].li = (short)li;
        vis[vis_n].off = (short)off;
        vis_n++;
      }
    }
    if (follow) scroll = vis_n > room ? vis_n - room : 0;
    if (scroll < 0) scroll = 0;
    if (scroll > vis_n) scroll = vis_n;
    for (i = 0, row = r0 + 1; i < room && row < r0 + h - 1; i++, row++) {
      int vi = scroll + i;
      if (vi < 0 || vi >= vis_n) continue;
      li = vis[vi].li;
      if (logv[li].kind == 1 && vis[vi].off == 0) {
        ps(row, c0 + 1, "ea> ", A_YEL, inner_w);
        ps(row, c0 + 5, logv[li].text, A_WHT, inner_w - 4);
      } else {
        int indent = logv[li].kind == 1 ? 4 : 0;
        ps(row, c0 + 1 + indent, logv[li].text + vis[vi].off, log_kind_attr(logv[li].kind), inner_w - indent);
      }
    }
  }
  ps(r0 + h - 2, c0 + 1, "ea>", A_YEL, 3);
  ps(r0 + h - 2, c0 + 5, input, A_WHT, inner_w - 4);
  if (c0 + 5 + incur < c0 + w - 1) pc(r0 + h - 2, c0 + 5 + incur, incur < inlen ? input[incur] : ' ', A_CUR);
}

static int key_rows_for(int width) {
  /* The keys take about 84 columns. The hint (scanlines, the leave line, the download) takes about 92. */
  if (width >= 180) return 1;
  if (width >= 84) return 2;
  return 3;
}

static void paint_keys(int r0, int nrows_k) {
  static const char *keyn[] = { "F1", "F2", "F3", "F4", "F5", "F8", "F9", "Esc", "F6" };
  static const char *keyl[] = { "Help", "Results", "Setup", "Canvass", "Rerun", "Undo", "Reset", "Back", "Set up" };
  const char *leave = "Type theme ballot to leave the terminal.";
  const char *dl = "Download from the GitHub releases";
  int i, c = 0, row = r0;
  for (i = 0; i < 9; i++) {
    int lw = (int)strlen(keyn[i]) + 1 + (int)strlen(keyl[i]) + 1;
    if (c > 0 && c + lw > cols && row + 1 < r0 + nrows_k) { row++; c = 0; }
    if (c + lw > cols) break;
    ps(row, c, keyn[i], A_KLAB, cols - c);
    c += (int)strlen(keyn[i]);
    pc(row, c++, ' ', A_KEY);
    ps(row, c, keyl[i], A_KEY, cols - c);
    c += (int)strlen(keyl[i]);
    pc(row, c++, ' ', A_DEF);
  }
  /* Keep the hint off the keys. A crowded row pushes it down. */
  if ((c > cols / 3 || c + 14 + 42 > cols) && row + 1 < r0 + nrows_k) { row++; c = 0; }
  if (c + 14 <= cols) {
    ps(row, c, scanlines ? "[x]" : "[ ]", scanlines ? A_KLAB : A_GRY, 3);
    ps(row, c + 3, " Scanlines", A_GRY, 10);
    c += 14;
  }
  if (c > 0 && c + 1 + (int)strlen(leave) > cols && row + 1 < r0 + nrows_k) { row++; c = 0; }
  if (c + (int)strlen(leave) <= cols) {
    if (c) c++;
    ps(row, c, leave, A_GRY, (int)strlen(leave));
    c += (int)strlen(leave);
  }
  if (c > 0 && c + 1 + (int)strlen(dl) > cols && row + 1 < r0 + nrows_k) { row++; c = 0; }
  if (c + (int)strlen(dl) <= cols) {
    if (c) c++;
    ps(row, c, dl, A_CYN, (int)strlen(dl));
  }
}

static void paint(void) {
  int keyrows, body, r;
  term_size(&rows, &cols);
  if (rows > MAXR) rows = MAXR;
  if (cols > MAXC) cols = MAXC;
  if (rows < 8) rows = 8;
  if (cols < 40) cols = 40;
  keyrows = key_rows_for(cols);
  if (rows - 1 - keyrows < 8) keyrows = rows > 9 ? rows - 9 : 1;
  if (keyrows < 1) keyrows = 1;
  for (r = 0; r < rows; r++) memset(hit[r], 0xff, (size_t)cols * sizeof hit[0][0]);
  cls();
  ensure();
  paint_status();
  body = rows - 1 - keyrows;
  if (cols < 70) {
    int mh = body * 3 / 5;
    if (mh < 6) mh = body / 2;
    paint_map(1, 0, mh, cols);
    paint_cli(1 + mh, 0, body - mh, cols);
  } else {
    int left = cols * 2 / 5;
    if (left < 36) left = 36;
    if (cols - left < 28) left = cols - 28;
    paint_cli(1, 0, body, left);
    paint_map(1, left, body, cols - left);
  }
  paint_keys(1 + body, keyrows);
  flush_scr();
}

static void submit(void) {
  char raw[160];
  snprintf(raw, sizeof raw, "%s", input);
  if (raw[0]) {
    if (histn < HISTN) snprintf(hist[histn++], 160, "%s", raw);
    else {
      memmove(hist, hist + 1, (HISTN - 1) * 160);
      snprintf(hist[HISTN - 1], 160, "%s", raw);
    }
  }
  histi = -1;
  input[0] = 0;
  inlen = incur = 0;
  if (sound) fputc('\a', stdout);
  if (leaving(raw)) { run_line(raw); paint(); return; }
  run_line(raw);
}

static void complete(void) {
  static const char *cmds[] = { "help", "show", "get", "set", "parties", "party", "results", "state", "canvass", "zoom", "resim", "undo", "reset", "clear", "history", "scanlines", "sound", "theme", "about", "quit" };
  char w[6][80];
  int nw = 0, i, hits = 0;
  const char *stem, *match = NULL;
  int trail = inlen > 0 && input[inlen - 1] == ' ';
  words(input, w, &nw, 6);
  if (trail) nw++;
  stem = (!trail && nw > 0) ? w[nw - 1] : "";
  if (nw <= 1) {
    for (i = 0; i < (int)(sizeof cmds / sizeof cmds[0]); i++)
      if (!strncasecmp(cmds[i], stem, strlen(stem))) { hits++; match = cmds[i]; }
  } else if (eq(w[0], "set") || eq(w[0], "get")) {
    static const char *ks[] = { "chamber", "size", "system", "mene", "formula", "threshold", "expanded" };
    if (nw == 2) {
      for (i = 0; i < 7; i++) if (applies(ks[i]) && !strncasecmp(ks[i], stem, strlen(stem))) { hits++; match = ks[i]; }
    }
  } else if ((eq(w[0], "state") || eq(w[0], "zoom") || eq(w[0], "place")) && nw == 2) {
    for (i = 0; i < NPLACES; i++)
      if (shown(&PLACES[i]) && !strncasecmp(PLACES[i].id, stem, strlen(stem))) { hits++; match = PLACES[i].id; }
  }
  if (hits == 1 && match) {
    if (nw <= 1) snprintf(input, sizeof input, "%s ", match);
    else snprintf(input, sizeof input, "%s %s ", w[0], match);
    inlen = incur = (int)strlen(input);
  }
}

static void type_cmd(const char *s) {
  snprintf(input, sizeof input, "%s", s);
  inlen = incur = (int)strlen(input);
  submit();
}

static int on_map_click(int col, int row) {
  int c = col - 1, r = row - 1;
  if (r < 0 || c < 0 || r >= rows || c >= cols) return -1;
  return hit[r][c];
}

int cmd_tui(void) {
  if (!isatty(STDIN_FILENO) || !isatty(STDOUT_FILENO)) {
    fprintf(stderr, "ea needs a terminal. For a script, use: ea run\n");
    return 1;
  }
  config_default(&cfg);
  histi = -1;
  addlog(0, "Everything is a command here. Type help to begin, results for the count, or click a place on the map.");
  term_raw();
  paint();
  for (;;) {
    int key = term_key();
    int quit = 0;
    if (key == KEY_ERR) break;
    if (term_resized() || key == 0) { paint(); continue; }
    if (key == KEY_MOUSE) {
      int col, row, press, id;
      term_mouse(&col, &row, &press);
      id = on_map_click(col, row);
      if (id >= 0) hover = id;
      if (press && id >= 0) {
        char cmd[32];
        snprintf(cmd, sizeof cmd, "state %s", PLACES[id].id);
        type_cmd(cmd);
      }
      paint();
      continue;
    }
    if (key == KEY_F1) type_cmd("help");
    else if (key == KEY_F1 + 1) type_cmd("results");
    else if (key == KEY_F1 + 2) type_cmd("show");
    else if (key == KEY_F1 + 3) type_cmd("canvass");
    else if (key == KEY_F1 + 4) type_cmd("resim");
    else if (key == KEY_F1 + 5) type_cmd("show");
    else if (key == KEY_F1 + 7) type_cmd("undo");
    else if (key == KEY_F1 + 8) type_cmd("reset");
    else if (key == KEY_ESC) type_cmd("zoom out");
    else if (key == KEY_PGUP) { follow = 0; scroll -= 8; paint(); continue; }
    else if (key == KEY_PGDN) { scroll += 8; paint(); continue; }
    else if (key == KEY_UP) {
      if (histn) {
        if (histi < 0) histi = histn - 1;
        else if (histi > 0) histi--;
        snprintf(input, sizeof input, "%s", hist[histi]);
        inlen = incur = (int)strlen(input);
      }
    } else if (key == KEY_DOWN) {
      if (histi >= 0) {
        histi++;
        if (histi >= histn) { histi = -1; input[0] = 0; inlen = incur = 0; }
        else { snprintf(input, sizeof input, "%s", hist[histi]); inlen = incur = (int)strlen(input); }
      }
    } else if (key == KEY_LEFT) { if (incur > 0) incur--; }
    else if (key == KEY_RIGHT) { if (incur < inlen) incur++; }
    else if (key == KEY_HOME) incur = 0;
    else if (key == KEY_END) incur = inlen;
    else if (key == '\t') complete();
    else if (key == 127 || key == 8) {
      if (incur > 0) {
        memmove(input + incur - 1, input + incur, (size_t)(inlen - incur + 1));
        incur--;
        inlen--;
      }
    } else if (key == 21) { /* ctrl-u */
      input[0] = 0;
      inlen = incur = 0;
    } else if (key == 12) { /* ctrl-l */
      fputs("\033[2J", stdout);
    } else if (key == '\r' || key == '\n') {
      quit = leaving(input);
      submit();
      if (quit) { paint(); break; }
    } else if (key >= 32 && key < 127 && inlen < (int)sizeof input - 1) {
      memmove(input + incur + 1, input + incur, (size_t)(inlen - incur + 1));
      input[incur] = (char)key;
      incur++;
      inlen++;
      histi = -1;
    }
    paint();
  }
  drop_result();
  term_restore();
  return 0;
}
