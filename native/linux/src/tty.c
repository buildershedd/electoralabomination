/* The terminal front (ncurses): the results, each place, and every setting the engine lists (EA.ballot()). */
#include "engine.h"
#include <curses.h>
#include <langinfo.h>
#include <locale.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static Engine *ea;

static const char *str(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? json_node_get_string(n) : "";
}
static double num(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_VALUE(n) ? json_node_get_double(n) : 0;
}
static JsonArray *arr(JsonObject *o, const char *k) { return json_object_get_array_member(o, k); }
static JsonObject *at(JsonArray *a, guint i) { return json_array_get_object_element(a, i); }
static double element(JsonArray *a, guint i) { return i < json_array_get_length(a) ? json_array_get_double_element(a, i) : 0; }

/* text in a column `width` wide, however many bytes its letters take */
static void cell(int y, int x, int width, const char *s) {
  if (width <= 0 || y >= LINES || x >= COLS) return;
  wchar_t w[512];
  size_t n = mbstowcs(w, s, G_N_ELEMENTS(w) - 1);
  if (n == (size_t)-1) n = 0;
  w[n] = 0;
  int used = 0;
  size_t k = 0;
  for (; k < n; k++) {
    int c = wcwidth(w[k]);
    c = c < 0 ? 0 : c;
    if (used + c > width) break;
    used += c;
  }
  mvaddnwstr(y, x, w, (int)k);
}

/* ── the lines of a screen that scrolls ── */
typedef struct {
  char *text;
  char *right; /* what's set now, at the right */
  int kind;    /* 0 heading, 1 a line to pick */
  int ref, sub;
} Line;
static void line_clear(gpointer p) {
  Line *l = p;
  g_free(l->text);
  g_free(l->right);
}
static GArray *lines_new(void) {
  GArray *a = g_array_new(FALSE, FALSE, sizeof(Line));
  g_array_set_clear_func(a, line_clear);
  return a;
}
static void put(GArray *a, int kind, int ref, int sub, char *text, char *right) {
  Line l = { text, right, kind, ref, sub };
  g_array_append_val(a, l);
}

static void draw_list(GArray *a, int top, int rows, int sel, int *first) {
  if (sel < *first) *first = sel;
  if (sel >= *first + rows) *first = sel - rows + 1;
  if (*first == 1) *first = 0; /* keep the first heading in sight */
  for (int i = 0; i < rows && *first + i < (int)a->len; i++) {
    Line *l = &g_array_index(a, Line, *first + i);
    if (l->kind == 0) attron(A_BOLD);
    if (*first + i == sel) attron(A_REVERSE);
    move(top + i, 0);
    clrtoeol();
    int right = l->right ? MIN(COLS / 2, 40) : 0;
    cell(top + i, l->kind ? 2 : 0, COLS - right - 3, l->text);
    if (l->right) cell(top + i, COLS - right, right, l->right);
    attroff(A_BOLD | A_REVERSE);
  }
}

static int step(GArray *a, int sel, int by) {
  for (int i = sel + by; i >= 0 && i < (int)a->len; i += by)
    if (g_array_index(a, Line, i).kind) return i;
  return sel;
}

/* a list to pick one line of; -1 when left with Esc or q */
static int pick(const char *title, GArray *a, int sel) {
  int first = 0;
  if (sel < 0 || sel >= (int)a->len || !g_array_index(a, Line, sel).kind) sel = step(a, -1, 1);
  for (;;) {
    erase();
    attron(A_BOLD);
    cell(0, 0, COLS, title);
    attroff(A_BOLD);
    draw_list(a, 2, LINES - 3, sel, &first);
    cell(LINES - 1, 0, COLS, "↑↓  Enter  Esc");
    int c = getch();
    if (c == KEY_UP || c == 'k') sel = step(a, sel, -1);
    else if (c == KEY_DOWN || c == 'j') sel = step(a, sel, 1);
    else if (c == KEY_PPAGE) for (int i = 0; i < LINES - 4; i++) sel = step(a, sel, -1);
    else if (c == KEY_NPAGE) for (int i = 0; i < LINES - 4; i++) sel = step(a, sel, 1);
    else if (c == '\n' || c == KEY_ENTER) return sel;
    else if (c == 27 || c == 'q' || c == KEY_LEFT) return -1;
  }
}

/* ── the settings ── */
static const char *option_label(JsonObject *ctl, const char *value) {
  JsonArray *o = arr(ctl, "options");
  for (guint i = 0; i < json_array_get_length(o); i++)
    if (!strcmp(str(at(o, i), "value"), value)) return str(at(o, i), "label");
  return value;
}

static void settings(void) {
  int sel = 0, first = 0;
  for (;;) {
    JsonNode *root = engine_json(ea, "ballot", NULL);
    if (!root) return;
    JsonArray *sections = json_node_get_array(root);
    GArray *a = lines_new();
    for (guint s = 0; s < json_array_get_length(sections); s++) {
      JsonObject *sec = at(sections, s);
      put(a, 0, 0, 0, g_strdup_printf("%s · %s", str(sec, "caption"), str(sec, "title")), NULL);
      JsonArray *cs = arr(sec, "controls");
      for (guint c = 0; c < json_array_get_length(cs); c++) {
        JsonObject *ctl = at(cs, c);
        const char *kind = str(ctl, "kind"), *label = str(ctl, "label");
        if (!strcmp(kind, "note")) continue;
        char *value;
        if (!strcmp(kind, "toggle")) value = g_strdup(json_object_get_boolean_member(ctl, "value") ? "[x]" : "[ ]");
        else if (!strcmp(kind, "slider")) value = g_strdup_printf("‹ %s ›", str(ctl, "display"));
        else value = g_strdup(option_label(ctl, str(ctl, "value")));
        put(a, 1, (int)s, (int)c, g_strdup(*label ? label : str(sec, "caption")), value);
      }
    }
    if (sel <= 0 || sel >= (int)a->len || !g_array_index(a, Line, sel).kind) sel = step(a, MIN(sel, (int)a->len - 1) - 1, 1);
    erase();
    draw_list(a, 0, LINES - 1, sel, &first);
    cell(LINES - 1, 0, COLS, "↑↓  Enter  ←→  Esc");
    int c = getch();
    Line *l = &g_array_index(a, Line, sel);
    JsonObject *ctl = l->kind ? at(arr(at(sections, l->ref), "controls"), l->sub) : NULL;
    const char *kind = str(ctl, "kind"), *action = str(ctl, "action");
    if (c == KEY_UP || c == 'k') sel = step(a, sel, -1);
    else if (c == KEY_DOWN || c == 'j') sel = step(a, sel, 1);
    else if (c == 27 || c == 'q' || c == 's') {
      g_array_unref(a);
      json_node_unref(root);
      return;
    } else if (ctl && !strcmp(kind, "slider") && (c == KEY_LEFT || c == KEY_RIGHT)) {
      double v = num(ctl, "value") + (c == KEY_LEFT ? -1 : 1) * num(ctl, "step");
      engine_act_number(ea, action, CLAMP(v, num(ctl, "min"), num(ctl, "max")));
    } else if (ctl && (c == '\n' || c == KEY_ENTER || c == ' ')) {
      if (!strcmp(kind, "toggle")) engine_act_bool(ea, action, !json_object_get_boolean_member(ctl, "value"));
      else if (strcmp(kind, "slider")) {
        JsonArray *o = arr(ctl, "options");
        GArray *opts = lines_new();
        int now = 0;
        for (guint i = 0; i < json_array_get_length(o); i++) {
          if (!strcmp(str(at(o, i), "value"), str(ctl, "value"))) now = (int)i;
          put(opts, 1, (int)i, 0, g_strdup(str(at(o, i), "label")), *str(at(o, i), "desc") ? g_strdup(str(at(o, i), "desc")) : NULL);
        }
        int got = pick(l->text, opts, now);
        if (got >= 0) engine_act(ea, action, str(at(o, g_array_index(opts, Line, got).ref), "value"));
        g_array_unref(opts);
      }
    }
    g_array_unref(a);
    json_node_unref(root);
  }
}

/* ── one place ── */
static void one_place(const char *id) {
  JsonNode *root = engine_json(ea, "place", id), *res = engine_json(ea, "results", NULL);
  if (root && res && JSON_NODE_HOLDS_OBJECT(root)) {
    JsonObject *p = json_node_get_object(root);
    JsonArray *parties = arr(json_node_get_object(res), "parties"), *shares = arr(p, "shares"), *seats = arr(p, "seats"), *ds = arr(p, "districts");
    GArray *a = lines_new();
    for (guint j = 0; j < json_array_get_length(parties); j++)
      if (element(shares, j) > 0.05) put(a, 1, 0, 0, g_strdup(str(at(parties, j), "name")), g_strdup_printf("%5.1f%%  %d", element(shares, j), (int)element(seats, j)));
    for (guint i = 0; json_array_get_length(ds) > 1 && i < json_array_get_length(ds); i++) {
      JsonObject *d = at(ds, i);
      int w = (int)num(d, "winner");
      const char *name = str(d, "name");
      put(a, 1, 0, 0, *name ? g_strdup(name) : g_strdup_printf("%d", (int)num(d, "n")),
          w >= 0 ? g_strdup_printf("%s +%.1f", str(at(parties, w), "short"), num(d, "margin") * 100) : NULL);
    }
    pick(str(p, "name"), a, 0);
    g_array_unref(a);
  }
  if (root) json_node_unref(root);
  if (res) json_node_unref(res);
}

/* ── the results ── */
/* the lines of the first screen: the parties, the closest races, then every place */
static GArray *main_lines(JsonObject *r, GPtrArray *ids) {
  JsonArray *parties = arr(r, "parties"), *entities = arr(r, "entities"), *closest = arr(r, "closest");
  GArray *a = lines_new();
  for (guint j = 0; j < json_array_get_length(parties); j++) {
    JsonObject *p = at(parties, j);
    if (!json_object_get_boolean_member(p, "onBallot") || (num(p, "seats") == 0 && num(p, "vote") < 0.5)) continue;
    int change = (int)num(p, "change");
    put(a, 1, -1, 0, g_strdup(str(p, "name")),
        change ? g_strdup_printf("%4d  %+4d  %5.1f%%", (int)num(p, "seats"), change, num(p, "vote")) : g_strdup_printf("%4d        %5.1f%%", (int)num(p, "seats"), num(p, "vote")));
  }
  put(a, 0, 0, 0, g_strdup(""), NULL);
  for (guint i = 0; i < json_array_get_length(closest) && i < 6; i++) {
    JsonObject *c = at(closest, i);
    const char *label = str(c, "label");
    g_ptr_array_add(ids, g_strdup(str(c, "place")));
    put(a, 1, (int)ids->len - 1, 0, *label ? g_strdup_printf("%s · %s", str(c, "name"), label) : g_strdup(str(c, "name")),
        g_strdup_printf("%s +%.1f", str(at(parties, (guint)num(c, "winner")), "short"), num(c, "margin") * 100));
  }
  put(a, 0, 0, 0, g_strdup(""), NULL);
  for (guint i = 0; i < json_array_get_length(entities); i++) {
    JsonObject *e = at(entities, i);
    JsonArray *seats = arr(e, "seats");
    GString *s = g_string_new(NULL);
    for (guint j = 0; j < json_array_get_length(seats); j++)
      if (element(seats, j) > 0) g_string_append_printf(s, "%s %d  ", str(at(parties, j), "short"), (int)element(seats, j));
    g_ptr_array_add(ids, g_strdup(str(e, "id")));
    put(a, 1, (int)ids->len - 1, 0, g_strdup(str(e, "name")), g_string_free(s, FALSE));
  }
  return a;
}

static void ask(const char *prompt, char *out, int size) {
  move(LINES - 1, 0);
  clrtoeol();
  addstr(prompt);
  echo();
  curs_set(1);
  getnstr(out, size - 1);
  curs_set(0);
  noecho();
}

/* the keys, named in the chosen language */
static char *keys_line(void) {
  static const char *const KEYS[][2] = { { "s", "lay.settings" }, { "r", "mac.resimulate" }, { "u", "foot.undo" }, { "x", "tty.reset" }, { "c", "mac.copyCode" }, { "l", "mac.pasteCode" }, { "q", "mac.close" } };
  GString *out = g_string_new(NULL);
  for (guint i = 0; i < G_N_ELEMENTS(KEYS); i++) {
    char *name = engine_call(ea, "t", KEYS[i][1], NULL);
    g_string_append_printf(out, "%s %s   ", KEYS[i][0], name);
    g_free(name);
  }
  return g_string_free(out, FALSE);
}

static void run_screen(void) {
  initscr();
  cbreak();
  noecho();
  keypad(stdscr, TRUE);
  curs_set(0);
  set_escdelay(25);
  int sel = 0, first = 0;
  for (;;) {
    JsonNode *root = engine_json(ea, "results", NULL);
    if (!root) break;
    JsonObject *r = json_node_get_object(root);
    GPtrArray *ids = g_ptr_array_new_with_free_func(g_free);
    GArray *a = main_lines(r, ids);
    if (sel <= 0 || sel >= (int)a->len || !g_array_index(a, Line, sel).kind) sel = step(a, MIN(MAX(sel, 0), (int)a->len - 1) - 1, 1);
    erase();
    attron(A_BOLD);
    cell(0, 0, COLS, str(r, "headline"));
    attroff(A_BOLD);
    cell(1, 0, COLS, str(r, "sub"));
    char *keys = keys_line();
    draw_list(a, 3, LINES - 4, sel, &first);
    cell(LINES - 1, 0, COLS, keys);
    g_free(keys);
    int c = getch();
    if (c == KEY_UP || c == 'k') sel = step(a, sel, -1);
    else if (c == KEY_DOWN || c == 'j') sel = step(a, sel, 1);
    else if (c == KEY_PPAGE) for (int i = 0; i < LINES - 5; i++) sel = step(a, sel, -1);
    else if (c == KEY_NPAGE) for (int i = 0; i < LINES - 5; i++) sel = step(a, sel, 1);
    else if (c == 's') settings();
    else if (c == 'r') engine_act(ea, "resimulate", NULL);
    else if (c == 'u') engine_act(ea, "undo", NULL);
    else if (c == 'x') engine_act(ea, "reset", NULL);
    else if (c == 'c') {
      char *code = engine_call(ea, "shareCode", NULL);
      erase();
      mvaddstr(0, 0, code);
      g_free(code);
      getch();
    } else if (c == 'l') {
      char code[4096];
      ask("> ", code, sizeof code);
      g_free(engine_call(ea, "loadCode", code, NULL));
    } else if ((c == '\n' || c == KEY_ENTER) && g_array_index(a, Line, sel).ref >= 0) {
      one_place(g_ptr_array_index(ids, g_array_index(a, Line, sel).ref));
    }
    g_array_unref(a);
    g_ptr_array_unref(ids);
    json_node_unref(root);
    if (c == 'q') break;
  }
  endwin();
}

/* --print: the results as text, for scripts and tests */
static int print(void) {
  JsonNode *root = engine_json(ea, "results", NULL);
  if (!root) {
    fprintf(stderr, "%s\n", engine_error(ea) ? engine_error(ea) : "no results");
    return 1;
  }
  JsonObject *r = json_node_get_object(root);
  JsonArray *parties = arr(r, "parties");
  printf("%s\n%s\n", str(r, "headline"), str(r, "sub"));
  for (guint j = 0; j < json_array_get_length(parties); j++) {
    JsonObject *p = at(parties, j);
    if (json_object_get_boolean_member(p, "onBallot")) printf("%s\t%d\t%.2f\n", str(p, "name"), (int)num(p, "seats"), num(p, "vote"));
  }
  printf("total\t%d\n", (int)num(r, "totalSeats"));
  json_node_unref(root);
  return 0;
}

int main(int argc, char **argv) {
  setlocale(LC_ALL, "");
  /* the names need UTF-8, whatever the locale says */
  if (strcmp(nl_langinfo(CODESET), "UTF-8")) setlocale(LC_CTYPE, "C.UTF-8");
  char *lang = engine_system_lang(), *data = engine_find_data();
  gboolean printing = FALSE;
  for (int i = 1; i < argc; i++)
    if (!strcmp(argv[i], "--print")) printing = TRUE;
  ea = engine_new(data, lang);
  g_free(lang);
  g_free(data);
  if (!ea) return 1;
  /* --set action=value, in order (the settings the screen's lists send) */
  for (int i = 1; i + 1 < argc; i++) {
    if (strcmp(argv[i], "--set")) continue;
    char **kv = g_strsplit(argv[++i], "=", 2);
    if (!kv[1]) engine_act(ea, kv[0], NULL);
    else if (!strcmp(kv[1], "true") || !strcmp(kv[1], "false")) engine_act_bool(ea, kv[0], kv[1][0] == 't');
    else engine_act(ea, kv[0], kv[1]);
    g_strfreev(kv);
  }
  int status = 0;
  if (printing) status = print();
  else run_screen();
  engine_free(ea);
  return status;
}
