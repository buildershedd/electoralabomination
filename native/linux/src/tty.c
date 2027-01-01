/* The terminal front (ncurses): the results, each place, every setting the engine lists (EA.ballot())
 * and the other screens (EA.page()). */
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
  int kind;    /* 0 heading, 1 a line to pick, 2 more about the line above */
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
    cell(top + i, l->kind * 2, COLS - right - 3, l->text);
    if (l->right) cell(top + i, COLS - right, right, l->right);
    attroff(A_BOLD | A_REVERSE);
  }
}

static int step(GArray *a, int sel, int by) {
  for (int i = sel + by; i >= 0 && i < (int)a->len; i += by)
    if (g_array_index(a, Line, i).kind == 1) return i;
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

/* ── the other screens: the engine's lists of controls ── */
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

/* a note as lines no wider than `width` */
static void wrap(GArray *a, int kind, int ref, const char *text, int width) {
  char **paragraphs = g_strsplit(text, "\n", -1);
  for (char **p = paragraphs; *p; p++) {
    char **words = g_strsplit(*p, " ", -1);
    GString *line = g_string_new(NULL);
    for (char **w = words; *w; w++) {
      if (line->len && g_utf8_strlen(line->str, -1) + 1 + g_utf8_strlen(*w, -1) > width) {
        put(a, kind, ref, 0, g_strdup(line->str), NULL);
        g_string_truncate(line, 0);
      }
      if (line->len) g_string_append_c(line, ' ');
      g_string_append(line, *w);
    }
    put(a, kind, ref, 0, g_string_free(line, FALSE), NULL);
    g_strfreev(words);
  }
  g_strfreev(paragraphs);
}

/* every line but a heading can be moved to, so the screen scrolls through the text as well */
static GArray *page_lines(JsonArray *items, int width) {
  GArray *a = lines_new();
  for (guint i = 0; i < json_array_get_length(items); i++) {
    JsonObject *it = at(items, i);
    const char *kind = str(it, "kind"), *label = str(it, "label");
    if (!strcmp(kind, "picture")) continue; /* no pictures in a terminal */
    if (!strcmp(kind, "head")) put(a, 0, (int)i, 0, g_strdup(str(it, "text")), NULL);
    else if (!strcmp(kind, "note")) wrap(a, 1, (int)i, str(it, "text"), width);
    else if (!strcmp(kind, "button")) put(a, 1, (int)i, 0, g_strdup_printf("[ %s ]", label), NULL);
    else {
      char *value;
      if (!strcmp(kind, "toggle")) value = g_strdup(json_object_get_boolean_member(it, "value") ? "[x]" : "[ ]");
      else if (!strcmp(kind, "slider")) value = g_strdup_printf("‹ %s ›", str(it, "display"));
      else if (!strcmp(kind, "menu")) value = g_strdup(option_label(it, str(it, "value")));
      else if (!strcmp(kind, "text")) value = g_strdup(str(it, "value"));
      else {
        JsonArray *v = arr(it, "values");
        GString *s = g_string_new(NULL);
        for (guint k = 0; k < json_array_get_length(v); k++) g_string_append_printf(s, "%s%s", k ? "  " : "", json_array_get_string_element(v, k));
        if (*str(it, "open")) g_string_append(s, "  ›");
        value = g_string_free(s, FALSE);
      }
      put(a, 1, (int)i, 0, g_strdup(*label ? label : str(it, "value")), value);
    }
  }
  return a;
}

/* a control was used: its answer may name the page to go to */
static void use(JsonObject *item, JsonNode *value, char **open) {
  JsonNode *out = engine_page_act(ea, item, value);
  if (out && JSON_NODE_HOLDS_OBJECT(out) && json_object_has_member(json_node_get_object(out), "open")) {
    g_free(*open);
    *open = g_strdup(str(json_node_get_object(out), "open"));
  }
  if (out) json_node_unref(out);
}

static void screen(const char *first_page) {
  char *id = g_strdup(first_page);
  int sel = 0, first = 0;
  while (*id) {
    JsonNode *root = engine_json(ea, "page", id);
    if (!root || !JSON_NODE_HOLDS_OBJECT(root)) {
      if (root) json_node_unref(root);
      break;
    }
    JsonObject *page = json_node_get_object(root);
    JsonArray *items = arr(page, "items");
    GArray *a = page_lines(items, COLS - 6);
    if (sel >= (int)a->len) sel = (int)a->len - 1;
    if (sel < 0 || !g_array_index(a, Line, sel).kind) sel = step(a, sel - 1, 1);
    erase();
    attron(A_BOLD);
    cell(0, 0, COLS, str(page, "title"));
    attroff(A_BOLD);
    draw_list(a, 2, LINES - 3, sel, &first);
    cell(LINES - 1, 0, COLS, "↑↓  Enter  ←→  Esc");
    timeout(json_object_has_member(page, "tick") ? (int)num(page, "tick") : -1);
    int c = getch();
    timeout(-1);
    Line *l = a->len ? &g_array_index(a, Line, MAX(sel, 0)) : NULL;
    JsonObject *it = l && l->kind ? at(items, l->ref) : NULL;
    const char *kind = str(it, "kind");
    gboolean enter = c == '\n' || c == KEY_ENTER || c == ' ';
    char *to = NULL;
    if (c == ERR) {
      JsonNode *out = engine_page_do(ea, "ui.tick", NULL);
      if (out) json_node_unref(out);
    } else if (c == KEY_UP || c == 'k') sel = step(a, sel, -1);
    else if (c == KEY_DOWN || c == 'j') sel = step(a, sel, 1);
    else if (c == KEY_PPAGE) for (int i = 0; i < LINES - 4; i++) sel = step(a, sel, -1);
    else if (c == KEY_NPAGE) for (int i = 0; i < LINES - 4; i++) sel = step(a, sel, 1);
    else if (c == 27 || c == 'q') to = g_strdup(str(page, "back"));
    else if (it && !strcmp(kind, "slider") && (c == KEY_LEFT || c == KEY_RIGHT)) {
      double v = num(it, "value") + (c == KEY_LEFT ? -1 : 1) * num(it, "step");
      use(it, json_node_init_double(json_node_alloc(), CLAMP(v, num(it, "min"), num(it, "max"))), &to);
    } else if (it && enter) {
      if (!strcmp(kind, "row") && *str(it, "open")) to = g_strdup(str(it, "open"));
      else if (!strcmp(kind, "button") && !(json_object_has_member(it, "disabled") && json_object_get_boolean_member(it, "disabled"))) {
        if (json_object_has_member(it, "copy")) {
          erase();
          mvaddstr(0, 0, str(it, "copy"));
          getch();
        } else if (json_object_has_member(it, "open")) to = g_strdup(str(it, "open"));
        else use(it, NULL, &to);
      } else if (!strcmp(kind, "toggle")) use(it, json_node_init_boolean(json_node_alloc(), !json_object_get_boolean_member(it, "value")), &to);
      else if (!strcmp(kind, "text")) {
        char text[512];
        ask("> ", text, sizeof text);
        if (*text) use(it, json_node_init_string(json_node_alloc(), text), &to);
      } else if (!strcmp(kind, "menu")) {
        JsonArray *o = arr(it, "options");
        GArray *opts = lines_new();
        int now = 0;
        for (guint i = 0; i < json_array_get_length(o); i++) {
          if (!strcmp(str(at(o, i), "value"), str(it, "value"))) now = (int)i;
          put(opts, 1, (int)i, 0, g_strdup(str(at(o, i), "label")), NULL);
        }
        int got = pick(l->text, opts, now);
        if (got >= 0) use(it, json_node_init_string(json_node_alloc(), str(at(o, g_array_index(opts, Line, got).ref), "value")), &to);
        g_array_unref(opts);
      }
    }
    if (to) {
      g_free(id);
      id = to;
      sel = first = 0;
    }
    g_array_unref(a);
    json_node_unref(root);
  }
  g_free(id);
  /* lets the engine drop the page */
  JsonNode *none = engine_json(ea, "page", "");
  if (none) json_node_unref(none);
}

/* the screens there are (painting borders needs a pointer, so that one is the windows' own) */
static void screens(void) {
  JsonNode *root = engine_json(ea, "menu", NULL);
  if (!root) return;
  JsonArray *entries = json_node_get_array(root);
  GArray *a = lines_new();
  for (guint i = 0; i < json_array_get_length(entries); i++)
    if (strcmp(str(at(entries, i), "id"), "borders")) put(a, 1, (int)i, 0, g_strdup(str(at(entries, i), "label")), NULL);
  char *title = engine_call(ea, "t", "menu.title", NULL), *cli = engine_call(ea, "t", "cli.prompt", NULL);
  put(a, 1, -1, 0, cli, NULL);
  int got = pick(title, a, 0);
  if (got >= 0) {
    int ref = g_array_index(a, Line, got).ref;
    const char *id = ref < 0 ? "command" : str(at(entries, (guint)ref), "id");
    screen(strcmp(id, "settings") ? id : "settings:plain");
  }
  g_free(title);
  g_array_unref(a);
  json_node_unref(root);
}

/* ── the results ── */
#define WEEKLY (-2) /* the ref of the Weekly Elections line */

/* the lines of the first screen: Weekly Elections, the parties, the closest races, then every place */
static GArray *main_lines(JsonObject *r, GPtrArray *ids, JsonObject *card) {
  JsonArray *parties = arr(r, "parties"), *entities = arr(r, "entities"), *closest = arr(r, "closest");
  GArray *a = lines_new();
  if (card) {
    /* its name and phase, and under them who is running (a line kept even while empty, so nothing moves when they arrive) */
    JsonArray *names = arr(card, "names");
    GString *who = g_string_new(NULL);
    for (guint i = 0; i < json_array_get_length(names); i++) g_string_append_printf(who, "%s%s", i ? ", " : "", json_array_get_string_element(names, i));
    put(a, 1, WEEKLY, 0, g_strdup(str(card, "title")), g_strdup(str(card, "phase")));
    put(a, 2, 0, 0, g_string_free(who, FALSE), NULL);
    put(a, 0, 0, 0, g_strdup(""), NULL);
  }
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

/* the keys, named in the chosen language */
static char *keys_line(void) {
  static const char *const KEYS[][2] = { { "s", "lay.settings" }, { "m", "menu.title" }, { "r", "mac.resimulate" }, { "u", "foot.undo" }, { "x", "tty.reset" }, { "w", "file.save" }, { "c", "mac.copyCode" }, { "l", "mac.pasteCode" }, { "q", "mac.close" } };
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
    JsonNode *weekly = engine_json(ea, "weeklyCard", NULL);
    JsonObject *card = weekly && JSON_NODE_HOLDS_OBJECT(weekly) ? json_node_get_object(weekly) : NULL;
    GArray *a = main_lines(r, ids, card);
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
    /* looks again when Weekly Elections has more to say */
    timeout(card ? (int)num(card, "tick") : -1);
    if (weekly) json_node_unref(weekly);
    int c = getch();
    timeout(-1);
    if (c == KEY_UP || c == 'k') sel = step(a, sel, -1);
    else if (c == KEY_DOWN || c == 'j') sel = step(a, sel, 1);
    else if (c == KEY_PPAGE) for (int i = 0; i < LINES - 5; i++) sel = step(a, sel, -1);
    else if (c == KEY_NPAGE) for (int i = 0; i < LINES - 5; i++) sel = step(a, sel, 1);
    else if (c == 's') settings();
    else if (c == 'm') screens();
    else if (c == 'r') engine_act(ea, "resimulate", NULL);
    else if (c == 'u') engine_act(ea, "undo", NULL);
    else if (c == 'x') engine_act(ea, "reset", NULL);
    else if (c == 'w') {
      /* into the folder it was started from */
      char *name = engine_file_name(), *said = NULL;
      if (engine_save_file(ea, name)) {
        char *line = engine_call(ea, "t", "file.savedTo", NULL);
        char **parts = g_strsplit(line, "{where}", 2);
        said = g_strconcat(parts[0], name, parts[1] ? parts[1] : "", NULL);
        g_strfreev(parts);
        g_free(line);
      } else said = engine_call(ea, "t", "file.saveFail", NULL);
      erase();
      mvaddstr(0, 0, said);
      g_free(said);
      g_free(name);
      getch();
    } else if (c == 'c') {
      char *code = engine_call(ea, "shareCode", NULL);
      erase();
      mvaddstr(0, 0, code);
      g_free(code);
      getch();
    } else if (c == 'l') {
      char code[4096];
      ask("> ", code, sizeof code);
      g_free(engine_call(ea, "loadCode", code, NULL));
    } else if ((c == '\n' || c == KEY_ENTER) && g_array_index(a, Line, sel).ref == WEEKLY) {
      screen("weekly");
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

static int print_page(const char *id) {
  JsonNode *root = engine_json(ea, "page", id);
  /* Simulate runs on until it has them all */
  while (root && JSON_NODE_HOLDS_OBJECT(root) && !strcmp(id, "simulate") && json_object_has_member(json_node_get_object(root), "tick")) {
    json_node_unref(root);
    root = engine_json(ea, "page", id);
  }
  if (!root || !JSON_NODE_HOLDS_OBJECT(root)) return 1;
  JsonObject *page = json_node_get_object(root);
  printf("%s\n", str(page, "title"));
  GArray *a = page_lines(arr(page, "items"), 100);
  for (guint i = 0; i < a->len; i++) {
    Line *l = &g_array_index(a, Line, i);
    printf("%s%s%s\n", l->text, l->right ? "\t" : "", l->right ? l->right : "");
  }
  g_array_unref(a);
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
  /* a scenario file named on its own: opened before anything is shown or set on top of it */
  for (int i = 1; i < argc; i++) {
    if (!g_str_has_suffix(argv[i], ".elabs") || !strcmp(argv[i - 1], "--set") || !strcmp(argv[i - 1], "--page") || !strcmp(argv[i - 1], "--save")) continue;
    const char *only = "";
    for (int j = 1; j + 1 < argc; j++)
      if (!strcmp(argv[j], "--only")) only = argv[j + 1];
    const char *why = engine_open_parts(ea, argv[i], only);
    if (why) { g_printerr("electoral-abomination: %s: %s\n", argv[i], why); engine_free(ea); return 1; }
  }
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
  const char *page = NULL;
  for (int i = 1; i + 1 < argc; i++)
    if (!strcmp(argv[i], "--page")) page = argv[i + 1];
  /* --save file.elabs: written after the settings above */
  const char *save = NULL;
  for (int i = 1; i + 1 < argc; i++)
    if (!strcmp(argv[i], "--save")) save = argv[i + 1];
  if (save && !engine_save_file(ea, save)) { g_printerr("electoral-abomination: couldn't save %s\n", save); status = 1; }
  else if (save && !page && !printing) status = 0;
  else if (page) status = print_page(page);
  else if (printing) status = print();
  else run_screen();
  engine_free(ea);
  return status;
}
