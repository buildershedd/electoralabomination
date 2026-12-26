/* The GTK 4 front: settings, map and results, in one of the app's layouts, and the other screens (parties,
 * tickets, issues, coalitions, Simulate, infobox, election night, borders) from the engine's lists of controls. */
#include "map.h"
#include <gtk/gtk.h>
#include <string.h>

typedef enum { LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAY_NEO, LAY_COMMAND, LAYS } Layout;
static const char *LAY_ID[LAYS] = { "mac", "ribbon", "classic", "ballot", "neo", "command" };

typedef struct {
  Engine *ea;
  MapCache *cache;
  Map *map;
  GtkWindow *window;
  GtkWidget *body;      /* what the layout arranges */
  GtkWidget *settings, *results, *drawing, *headline, *sub, *undo;
  Layout layout;
  char *open;           /* the place shown in the results panel, or null */
  guint pending;        /* a rebuild waiting for the loop */
  GString *css;
  GtkCssProvider *provider;
  double scale, ox, oy; /* map frame → widget, as last drawn */
  char *page;           /* the screen that's open, or null */
  char *back;           /* where its Back button goes ("" closes it) */
  GtkWidget *panel, *panel_title, *panel_back, *items, *zooms, *menu, *tiles, *log;
  GPtrArray *slots;     /* Slot: the open page's widgets */
  guint tick, tick_ms, redraw;
  gboolean paint;       /* the borders editor: the pointer paints the map */
  double zoom, panx, pany, fromx, fromy;
  int last[3];          /* the shape last painted */
  char *prefs;          /* EA.prefs() as last read */
  GtkWidget *entry;     /* the command line */
} App;
typedef struct { char *json; GtkWidget *w; } Slot;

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

/* the engine's translation of a key; the few are kept until the language changes */
static GHashTable *kept;
static const char *tr(App *app, const char *key) {
  if (!kept) kept = g_hash_table_new_full(g_str_hash, g_str_equal, NULL, g_free);
  char *v = g_hash_table_lookup(kept, key);
  if (!v) g_hash_table_insert(kept, (gpointer)key, v = engine_call(app->ea, "t", key, NULL));
  return v;
}
static void refresh(App *app);
typedef enum { NAMED_LABEL, NAMED_TIP, NAMED_PLACEHOLDER, NAMED_SPOKEN } Naming;
static struct { GtkWidget *w; const char *key; Naming how; } named[24];
static int nameds;
static void name_one(App *app, int i) {
  const char *text = tr(app, named[i].key);
  GtkWidget *w = named[i].w;
  if (named[i].how == NAMED_LABEL) gtk_button_set_label(GTK_BUTTON(w), text);
  if (named[i].how == NAMED_PLACEHOLDER) gtk_entry_set_placeholder_text(GTK_ENTRY(w), text);
  if (named[i].how == NAMED_TIP) gtk_widget_set_tooltip_text(w, text);
  if (named[i].how != NAMED_LABEL) gtk_accessible_update_property(GTK_ACCESSIBLE(w), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
}
static void name_by(App *app, GtkWidget *w, const char *key, Naming how) {
  g_assert(nameds < (int)G_N_ELEMENTS(named));
  named[nameds].w = w, named[nameds].key = key, named[nameds].how = how;
  name_one(app, nameds++);
}
static void arrange(App *app);
/* the language and layout chosen in Preferences; true if anything changed */
static gboolean read_prefs(App *app) {
  JsonNode *root = engine_json(app->ea, "prefs", NULL);
  if (!root) return FALSE;
  char *now = json_to_string(root, FALSE);
  gboolean changed = !app->prefs || strcmp(now, app->prefs);
  if (changed) {
    JsonObject *p = json_node_get_object(root);
    for (int i = 0; i < LAYS; i++)
      if (!strcmp(str(p, "layout"), LAY_ID[i])) app->layout = (Layout)i;
    gtk_widget_set_default_direction(json_object_get_boolean_member(p, "rtl") ? GTK_TEXT_DIR_RTL : GTK_TEXT_DIR_LTR);
  }
  g_free(app->prefs);
  app->prefs = now;
  json_node_unref(root);
  return changed;
}
static void remap(App *app);
static gboolean later(gpointer p) {
  App *app = p;
  app->pending = 0;
  refresh(app);
  return G_SOURCE_REMOVE;
}
/* after the signal that asked has finished with its widget */
static void changed(App *app) {
  if (!app->pending) app->pending = g_idle_add(later, app);
}

static GtkWidget *label(const char *text, const char *class) {
  GtkWidget *l = gtk_label_new(text);
  gtk_label_set_xalign(GTK_LABEL(l), 0);
  gtk_label_set_wrap(GTK_LABEL(l), TRUE);
  if (class) gtk_widget_add_css_class(l, class);
  return l;
}
static GtkWidget *cut(const char *text) {
  GtkWidget *l = gtk_label_new(text);
  gtk_label_set_xalign(GTK_LABEL(l), 0);
  gtk_label_set_ellipsize(GTK_LABEL(l), PANGO_ELLIPSIZE_END);
  gtk_widget_set_hexpand(l, TRUE);
  return l;
}
static GtkWidget *figure(const char *text) {
  GtkWidget *l = gtk_label_new(text);
  gtk_label_set_xalign(GTK_LABEL(l), 1);
  gtk_widget_add_css_class(l, "numeric");
  return l;
}
static void empty(GtkWidget *box) {
  for (GtkWidget *c; (c = gtk_widget_get_first_child(box));) gtk_box_remove(GTK_BOX(box), c);
}

/* ── the settings, from EA.ballot() ── */
/* what's chosen is cut to the column's width; the open list shows it whole */
static void chosen_setup(GtkSignalListItemFactory *f, GtkListItem *item, gpointer p) {
  GtkWidget *l = gtk_label_new(NULL);
  gtk_label_set_xalign(GTK_LABEL(l), 0);
  gtk_label_set_ellipsize(GTK_LABEL(l), PANGO_ELLIPSIZE_END);
  gtk_label_set_width_chars(GTK_LABEL(l), 16);
  gtk_label_set_max_width_chars(GTK_LABEL(l), 22);
  gtk_list_item_set_child(item, l);
}
static void chosen_bind(GtkSignalListItemFactory *f, GtkListItem *item, gpointer p) {
  gtk_label_set_text(GTK_LABEL(gtk_list_item_get_child(item)), gtk_string_object_get_string(gtk_list_item_get_item(item)));
}
static void ellipsize(GtkDropDown *d) {
  GtkListItemFactory *whole = g_object_ref(gtk_drop_down_get_factory(d)), *f = gtk_signal_list_item_factory_new();
  g_signal_connect(f, "setup", G_CALLBACK(chosen_setup), NULL);
  g_signal_connect(f, "bind", G_CALLBACK(chosen_bind), NULL);
  gtk_drop_down_set_factory(d, f);
  gtk_drop_down_set_list_factory(d, whole);
  g_object_unref(f);
  g_object_unref(whole);
}
static void on_drop(GtkDropDown *d, GParamSpec *p, App *app) {
  char **values = g_object_get_data(G_OBJECT(d), "values");
  guint i = gtk_drop_down_get_selected(d);
  if (i == GTK_INVALID_LIST_POSITION) return;
  engine_act(app->ea, g_object_get_data(G_OBJECT(d), "action"), values[i]);
  changed(app);
}
static void on_toggle(GtkCheckButton *b, App *app) {
  engine_act_bool(app->ea, g_object_get_data(G_OBJECT(b), "action"), gtk_check_button_get_active(b));
  changed(app);
}
/* sliders report every pixel: act once the hand rests */
static gboolean slid(gpointer p) {
  GtkRange *s = p;
  App *app = g_object_get_data(G_OBJECT(s), "app");
  g_object_set_data(G_OBJECT(s), "timer", NULL);
  engine_act_number(app->ea, g_object_get_data(G_OBJECT(s), "action"), gtk_range_get_value(s));
  changed(app);
  return G_SOURCE_REMOVE;
}
static void drop_timer(gpointer p) { g_source_remove(GPOINTER_TO_UINT(p)); }
static void on_slide(GtkRange *s, App *app) {
  g_object_set_data_full(G_OBJECT(s), "timer", NULL, NULL);
  g_object_set_data_full(G_OBJECT(s), "timer", GUINT_TO_POINTER(g_timeout_add(250, slid, s)), drop_timer);
}

static GtkWidget *control(App *app, JsonObject *ctl, const char *caption) {
  const char *kind = str(ctl, "kind"), *text = str(ctl, "label");
  if (!strcmp(kind, "note")) return NULL;
  if (!strcmp(kind, "toggle")) {
    GtkWidget *b = gtk_check_button_new_with_label(text);
    gtk_check_button_set_active(GTK_CHECK_BUTTON(b), json_object_get_boolean_member(ctl, "value"));
    g_object_set_data_full(G_OBJECT(b), "action", g_strdup(str(ctl, "action")), g_free);
    g_signal_connect(b, "toggled", G_CALLBACK(on_toggle), app);
    return b;
  }
  GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
  if (*text) gtk_box_append(GTK_BOX(box), label(text, "dim-label"));
  if (!strcmp(kind, "slider")) {
    GtkWidget *row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 6);
    GtkWidget *s = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, num(ctl, "min"), num(ctl, "max"), num(ctl, "step"));
    gtk_range_set_value(GTK_RANGE(s), num(ctl, "value"));
    gtk_widget_set_hexpand(s, TRUE);
    gtk_widget_set_size_request(s, 130, -1);
    gtk_accessible_update_property(GTK_ACCESSIBLE(s), GTK_ACCESSIBLE_PROPERTY_LABEL, *text ? text : caption, -1);
    g_object_set_data_full(G_OBJECT(s), "action", g_strdup(str(ctl, "action")), g_free);
    g_object_set_data(G_OBJECT(s), "app", app);
    g_signal_connect(s, "value-changed", G_CALLBACK(on_slide), app);
    gtk_box_append(GTK_BOX(row), s);
    gtk_box_append(GTK_BOX(row), figure(str(ctl, "display")));
    gtk_box_append(GTK_BOX(box), row);
    return box;
  }
  JsonArray *options = arr(ctl, "options");
  guint n = json_array_get_length(options), now = 0;
  char **labels = g_new0(char *, n + 1), **values = g_new0(char *, n + 1);
  for (guint i = 0; i < n; i++) {
    labels[i] = g_strdup(str(at(options, i), "label"));
    values[i] = g_strdup(str(at(options, i), "value"));
    if (!strcmp(values[i], str(ctl, "value"))) now = i;
  }
  GtkWidget *d = gtk_drop_down_new_from_strings((const char *const *)labels);
  g_strfreev(labels);
  ellipsize(GTK_DROP_DOWN(d));
  gtk_drop_down_set_selected(GTK_DROP_DOWN(d), now);
  if (n > 12) {
    gtk_drop_down_set_expression(GTK_DROP_DOWN(d), gtk_property_expression_new(GTK_TYPE_STRING_OBJECT, NULL, "string"));
    gtk_drop_down_set_enable_search(GTK_DROP_DOWN(d), TRUE);
  }
  gtk_accessible_update_property(GTK_ACCESSIBLE(d), GTK_ACCESSIBLE_PROPERTY_LABEL, *text ? text : caption, -1);
  g_object_set_data_full(G_OBJECT(d), "action", g_strdup(str(ctl, "action")), g_free);
  g_object_set_data_full(G_OBJECT(d), "values", values, (GDestroyNotify)g_strfreev);
  g_signal_connect(d, "notify::selected", G_CALLBACK(on_drop), app);
  gtk_box_append(GTK_BOX(box), d);
  return box;
}

/* the sections: down a column, side by side across the top, or as tabs (the ribbon) */
static void fill_settings(App *app) {
  GtkWidget *host = app->settings;
  int tab = GPOINTER_TO_INT(g_object_get_data(G_OBJECT(host), "tab"));
  empty(host);
  JsonNode *root = engine_json(app->ea, "ballot", NULL);
  if (!root) return;
  JsonArray *sections = json_node_get_array(root);
  GtkWidget *stack = NULL;
  if (app->layout == LAY_RIBBON) {
    stack = gtk_stack_new();
    gtk_stack_set_vhomogeneous(GTK_STACK(stack), TRUE);
    GtkWidget *switcher = gtk_stack_switcher_new();
    gtk_stack_switcher_set_stack(GTK_STACK_SWITCHER(switcher), GTK_STACK(stack));
    gtk_widget_set_halign(switcher, GTK_ALIGN_START);
    gtk_box_append(GTK_BOX(host), switcher);
    gtk_box_append(GTK_BOX(host), stack);
  }
  for (guint i = 0; i < json_array_get_length(sections); i++) {
    JsonObject *sec = at(sections, i);
    GtkWidget *box = gtk_box_new(app->layout == LAY_RIBBON ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL, app->layout == LAY_RIBBON ? 16 : 6);
    gtk_widget_add_css_class(box, "section");
    if (app->layout != LAY_RIBBON) gtk_box_append(GTK_BOX(box), label(str(sec, "caption"), "heading"));
    JsonArray *cs = arr(sec, "controls");
    for (guint c = 0; c < json_array_get_length(cs); c++) {
      GtkWidget *w = control(app, at(cs, c), str(sec, "caption"));
      if (!w) continue;
      if (app->layout == LAY_RIBBON) gtk_widget_set_valign(w, GTK_ALIGN_START);
      gtk_box_append(GTK_BOX(box), w);
    }
    if (stack) {
      char name[16];
      g_snprintf(name, sizeof name, "%u", i);
      gtk_stack_add_titled(GTK_STACK(stack), box, name, str(sec, "caption"));
    } else {
      if (app->layout == LAY_CLASSIC) gtk_widget_set_size_request(box, 210, -1);
      gtk_box_append(GTK_BOX(host), box);
    }
  }
  if (stack) {
    char name[16];
    g_snprintf(name, sizeof name, "%d", CLAMP(tab, 0, (int)json_array_get_length(sections) - 1));
    gtk_stack_set_visible_child_name(GTK_STACK(stack), name);
    g_object_set_data(G_OBJECT(host), "stack", stack);
  } else {
    g_object_set_data(G_OBJECT(host), "stack", NULL);
  }
  json_node_unref(root);
}

/* ── the results ── */
static void on_open(GtkButton *b, App *app) {
  g_free(app->open);
  app->open = g_strdup(g_object_get_data(G_OBJECT(b), "place"));
  changed(app);
}
static void on_close(GtkButton *b, App *app) {
  g_clear_pointer(&app->open, g_free);
  changed(app);
}
/* a party's colour as a bar beside its figures: one CSS class a colour */
static GtkWidget *swatch(App *app, const char *hex) {
  double r, g, b;
  map_colour(hex, &r, &g, &b);
  char class[16];
  g_snprintf(class, sizeof class, "c%02x%02x%02x", (int)(r * 255), (int)(g * 255), (int)(b * 255));
  if (!strstr(app->css->str, class)) {
    g_string_append_printf(app->css, ".swatch.%s{background:#%s;}", class, class + 1);
    gtk_css_provider_load_from_string(app->provider, app->css->str);
  }
  GtkWidget *w = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
  gtk_widget_set_size_request(w, 10, 10);
  gtk_widget_set_valign(w, GTK_ALIGN_CENTER);
  gtk_widget_add_css_class(w, "swatch");
  gtk_widget_add_css_class(w, class);
  return w;
}
static GtkWidget *row(void) { return gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8); }
static GtkWidget *place_button(App *app, const char *id, GtkWidget *inside) {
  GtkWidget *b = gtk_button_new();
  gtk_button_set_child(GTK_BUTTON(b), inside);
  gtk_widget_add_css_class(b, "flat");
  g_object_set_data_full(G_OBJECT(b), "place", g_strdup(id), g_free);
  g_signal_connect(b, "clicked", G_CALLBACK(on_open), app);
  return b;
}

static void fill_place(App *app, JsonArray *parties) {
  JsonNode *root = engine_json(app->ea, "place", app->open);
  if (!root || !JSON_NODE_HOLDS_OBJECT(root)) {
    g_clear_pointer(&app->open, g_free);
    if (root) json_node_unref(root);
    return;
  }
  JsonObject *p = json_node_get_object(root);
  GtkWidget *head = row(), *back = gtk_button_new_with_label(tr(app, "mac.close"));
  GtkWidget *name = cut(str(p, "name"));
  gtk_widget_add_css_class(name, "title-3");
  g_signal_connect(back, "clicked", G_CALLBACK(on_close), app);
  gtk_box_append(GTK_BOX(head), name);
  gtk_box_append(GTK_BOX(head), back);
  gtk_box_append(GTK_BOX(app->results), head);
  JsonArray *shares = arr(p, "shares"), *seats = arr(p, "seats"), *ds = arr(p, "districts");
  for (guint j = 0; j < json_array_get_length(parties); j++) {
    if (element(shares, j) <= 0.05) continue;
    GtkWidget *line = row();
    char *share = engine_format(app->ea, "pct", element(shares, j), 1), *n = engine_format(app->ea, "num", element(seats, j), 0);
    gtk_box_append(GTK_BOX(line), swatch(app, str(at(parties, j), "color")));
    gtk_box_append(GTK_BOX(line), cut(str(at(parties, j), "name")));
    gtk_box_append(GTK_BOX(line), figure(share));
    if (element(seats, j) > 0) gtk_box_append(GTK_BOX(line), figure(n));
    gtk_box_append(GTK_BOX(app->results), line);
    g_free(share);
    g_free(n);
  }
  for (guint i = 0; json_array_get_length(ds) > 1 && i < json_array_get_length(ds); i++) {
    JsonObject *d = at(ds, i);
    int w = (int)num(d, "winner");
    if (w < 0) continue;
    GtkWidget *line = row();
    const char *dn = str(d, "name");
    char *number = *dn ? g_strdup(dn) : g_strdup_printf("%s %d", tr(app, "sp.district"), (int)num(d, "n"));
    char *m = engine_format(app->ea, "pct", num(d, "margin") * 100, 1);
    char *lead = g_strdup_printf("%s +%s", str(at(parties, (guint)w), "short"), m);
    gtk_box_append(GTK_BOX(line), swatch(app, str(at(parties, (guint)w), "color")));
    gtk_box_append(GTK_BOX(line), cut(number));
    gtk_box_append(GTK_BOX(line), figure(lead));
    gtk_box_append(GTK_BOX(app->results), line);
    g_free(number);
    g_free(m);
    g_free(lead);
  }
  json_node_unref(root);
}

static void fill_results(App *app) {
  empty(app->results);
  JsonNode *root = engine_json(app->ea, "results", NULL);
  if (!root) return;
  JsonObject *r = json_node_get_object(root);
  JsonArray *parties = arr(r, "parties"), *closest = arr(r, "closest");
  gtk_label_set_text(GTK_LABEL(app->headline), str(r, "headline"));
  gtk_label_set_text(GTK_LABEL(app->sub), str(r, "sub"));
  if (app->open) fill_place(app, parties);
  if (!app->open) {
    for (guint j = 0; j < json_array_get_length(parties); j++) {
      JsonObject *p = at(parties, j);
      if (!json_object_get_boolean_member(p, "onBallot") || (num(p, "seats") == 0 && num(p, "vote") < 0.5)) continue;
      GtkWidget *line = row();
      char *seats = engine_format(app->ea, "num", num(p, "seats"), 0), *vote = engine_format(app->ea, "pct", num(p, "vote"), 1);
      GtkWidget *n = figure(seats);
      gtk_widget_add_css_class(n, "title-3");
      gtk_box_append(GTK_BOX(line), swatch(app, str(p, "color")));
      gtk_box_append(GTK_BOX(line), cut(str(p, "name")));
      gtk_box_append(GTK_BOX(line), figure(vote));
      gtk_box_append(GTK_BOX(line), n);
      gtk_box_append(GTK_BOX(app->results), line);
      g_free(seats);
      g_free(vote);
    }
    gtk_box_append(GTK_BOX(app->results), label(tr(app, "sp.closest"), "heading"));
    for (guint i = 0; i < json_array_get_length(closest) && i < 8; i++) {
      JsonObject *c = at(closest, i);
      const char *d = str(c, "label");
      JsonObject *w = at(parties, (guint)num(c, "winner"));
      GtkWidget *line = row();
      char *name = *d ? g_strdup_printf("%s · %s", str(c, "name"), d) : g_strdup(str(c, "name"));
      char *m = engine_format(app->ea, "pct", num(c, "margin") * 100, 1);
      char *lead = g_strdup_printf("%s +%s", str(w, "short"), m);
      gtk_box_append(GTK_BOX(line), swatch(app, str(w, "color")));
      gtk_box_append(GTK_BOX(line), cut(name));
      gtk_box_append(GTK_BOX(line), figure(lead));
      gtk_box_append(GTK_BOX(app->results), place_button(app, str(c, "place"), line));
      g_free(name);
      g_free(m);
      g_free(lead);
    }
  }
  json_node_unref(root);
}

/* ── the map ── */
static void trace(cairo_t *cr, const Ring *r) {
  cairo_move_to(cr, r->xy[0], r->xy[1]);
  for (int i = 1; i < r->n; i++) cairo_line_to(cr, r->xy[2 * i], r->xy[2 * i + 1]);
}
static void draw_map(GtkDrawingArea *area, cairo_t *cr, int width, int height, gpointer p) {
  App *app = p;
  Map *m = app->map;
  if (!m || m->width <= 0) return;
  double fit = MIN((width - 8) / m->width, (height - 8) / m->height);
  app->scale = fit * app->zoom;
  app->ox = (width - m->width * app->scale) / 2 - m->x * app->scale + app->panx;
  app->oy = (height - m->height * app->scale) / 2 - m->y * app->scale + app->pany;
  cairo_save(cr);
  cairo_translate(cr, app->ox, app->oy);
  cairo_scale(cr, app->scale, app->scale);
  cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD);
  double hair = 0.6 / app->scale;
  GArray *within = NULL;
  cairo_save(cr);
  for (guint i = 0; i < m->shapes->len; i++) {
    Shape *s = &g_array_index(m->shapes, Shape, i);
    if (s->within != within) {
      within = s->within;
      cairo_restore(cr);
      cairo_save(cr);
      if (within) {
        for (guint k = 0; k < within->len; k++) {
          trace(cr, &g_array_index(within, Ring, k));
          cairo_close_path(cr);
        }
        cairo_clip(cr);
      }
    }
    for (guint k = 0; k < s->rings->len; k++) {
      trace(cr, &g_array_index(s->rings, Ring, k));
      cairo_close_path(cr);
    }
    cairo_set_source_rgb(cr, s->r, s->g, s->b);
    cairo_fill_preserve(cr);
    cairo_set_line_width(cr, hair); /* closes the seams between neighbours */
    cairo_stroke(cr);
  }
  cairo_restore(cr);
  cairo_set_source_rgb(cr, 1, 1, 1);
  cairo_set_line_width(cr, 1.2 / app->scale);
  for (guint i = 0; i < m->lines->len; i++) trace(cr, &g_array_index(m->lines, Ring, i));
  cairo_stroke(cr);
  cairo_restore(cr);
  cairo_select_font_face(cr, "sans-serif", CAIRO_FONT_SLANT_NORMAL, CAIRO_FONT_WEIGHT_BOLD);
  cairo_set_font_size(cr, 11);
  for (guint i = 0; i < m->labels->len; i++) {
    Label *l = &g_array_index(m->labels, Label, i);
    cairo_text_extents_t t;
    cairo_text_extents(cr, l->text, &t);
    cairo_move_to(cr, l->x * app->scale + app->ox - t.width / 2, l->y * app->scale + app->oy + t.height / 2);
    cairo_text_path(cr, l->text);
    cairo_set_source_rgba(cr, 1, 1, 1, 0.85);
    cairo_set_line_width(cr, 3);
    cairo_stroke_preserve(cr);
    cairo_set_source_rgb(cr, 0.07, 0.07, 0.07);
    cairo_fill(cr);
  }
}
static void zoom_by(App *app, double f, double x, double y) {
  double z = CLAMP(app->zoom * f, 1, 40), k = z / app->zoom;
  /* keep the point under the pointer where it is */
  double cx = gtk_widget_get_width(app->drawing) / 2.0, cy = gtk_widget_get_height(app->drawing) / 2.0;
  app->panx = (x - cx) - (x - cx - app->panx) * k;
  app->pany = (y - cy) - (y - cy - app->pany) * k;
  app->zoom = z;
  if (z == 1) app->panx = app->pany = 0;
  gtk_widget_queue_draw(app->drawing);
}
static void on_motion(GtkEventControllerMotion *c, double x, double y, App *app) { app->fromx = x, app->fromy = y; }
static gboolean on_scroll(GtkEventControllerScroll *c, double dx, double dy, App *app) {
  if (!app->paint) return FALSE;
  zoom_by(app, dy < 0 ? 1.25 : 0.8, app->fromx, app->fromy);
  return TRUE;
}
static void zoom_in(GtkButton *b, App *app) { zoom_by(app, 1.6, gtk_widget_get_width(app->drawing) / 2.0, gtk_widget_get_height(app->drawing) / 2.0); }
static void zoom_out(GtkButton *b, App *app) { zoom_by(app, 1 / 1.6, gtk_widget_get_width(app->drawing) / 2.0, gtk_widget_get_height(app->drawing) / 2.0); }
static void zoom_fit(GtkButton *b, App *app) { zoom_by(app, 1.0 / 40, 0, 0); }

/* the borders editor's pointer: down, move, up over whatever shape is there */
static void point(App *app, const char *phase, double x, double y) {
  if (!app->map || app->scale <= 0) return;
  double wx = (x - app->ox) / app->scale, wy = (y - app->oy) / app->scale;
  const Shape *s = map_shape_at(app->map, wx, wy);
  int id[3] = { -1, -1, -1 };
  if (s) memcpy(id, s->id, sizeof id);
  if (!strcmp(phase, "move") && (!s || !memcmp(id, app->last, sizeof id))) return;
  memcpy(app->last, id, sizeof id);
  char json[200], fx[32], fy[32];
  g_snprintf(json, sizeof json, "{\"phase\":\"%s\",\"ci\":%d,\"k\":%d,\"unit\":%d,\"x\":%s,\"y\":%s}", phase, id[0], id[1], id[2],
             g_ascii_dtostr(fx, sizeof fx, wx), g_ascii_dtostr(fy, sizeof fy, wy));
  g_free(engine_call(app->ea, "pointer", json, NULL));
}
static gboolean repaint(gpointer p) {
  App *app = p;
  app->redraw = 0;
  remap(app);
  return G_SOURCE_REMOVE;
}
static void on_drag(GtkGestureDrag *g, double x, double y, App *app) {
  if (!app->paint) return;
  app->fromx = x, app->fromy = y;
  point(app, "down", x, y);
  remap(app);
}
static void on_drag_move(GtkGestureDrag *g, double dx, double dy, App *app) {
  double x, y;
  if (!app->paint || !gtk_gesture_drag_get_start_point(g, &x, &y)) return;
  point(app, "move", x + dx, y + dy);
  if (!app->redraw) app->redraw = g_timeout_add(60, repaint, app);
}
static void on_drag_end(GtkGestureDrag *g, double dx, double dy, App *app) {
  if (!app->paint) return;
  point(app, "up", 0, 0);
  changed(app);
}
static void on_pan_begin(GtkGestureDrag *g, double x, double y, App *app) { app->fromx = app->panx, app->fromy = app->pany; }
static void on_pan(GtkGestureDrag *g, double dx, double dy, App *app) {
  if (!app->paint) return;
  app->panx = app->fromx + dx, app->pany = app->fromy + dy;
  gtk_widget_queue_draw(app->drawing);
}
static void on_click(GtkGestureClick *g, int n, double x, double y, App *app) {
  if (app->paint || !app->map || app->scale <= 0) return;
  const char *place = map_place_at(app->map, (x - app->ox) / app->scale, (y - app->oy) / app->scale);
  if (!place) return;
  g_free(app->open);
  app->open = g_strdup(place);
  changed(app);
}

/* ── the other screens ── */
static void slot_free(gpointer p) {
  Slot *s = p;
  g_free(s->json);
  g_free(s);
}
static void open_page(App *app, const char *id);

/* a control's action, with its value if it has one; takes the value */
static void page_send(App *app, JsonObject *item, JsonNode *value) {
  JsonNode *out = engine_page_act(app->ea, item, value);
  if (out && JSON_NODE_HOLDS_OBJECT(out) && json_object_has_member(json_node_get_object(out), "open"))
    open_page(app, str(json_node_get_object(out), "open"));
  if (out) json_node_unref(out);
  changed(app);
}
static JsonObject *item_of(GtkWidget *w) { return json_node_get_object(g_object_get_data(G_OBJECT(w), "item")); }
static void keep_item(GtkWidget *w, JsonObject *item) {
  g_object_set_data_full(G_OBJECT(w), "item", json_node_init_object(json_node_alloc(), item), (GDestroyNotify)json_node_unref);
}
static void on_page_button(GtkButton *b, App *app) {
  JsonObject *item = item_of(GTK_WIDGET(b));
  if (json_object_has_member(item, "copy")) gdk_clipboard_set_text(gtk_widget_get_clipboard(GTK_WIDGET(b)), str(item, "copy"));
  else if (json_object_has_member(item, "open")) open_page(app, str(item, "open"));
  else page_send(app, item, NULL);
}
static void on_page_toggle(GtkCheckButton *b, App *app) {
  page_send(app, item_of(GTK_WIDGET(b)), json_node_init_boolean(json_node_alloc(), gtk_check_button_get_active(b)));
}
static void on_page_drop(GtkDropDown *d, GParamSpec *p, App *app) {
  char **values = g_object_get_data(G_OBJECT(d), "values");
  guint i = gtk_drop_down_get_selected(d);
  if (i != GTK_INVALID_LIST_POSITION) page_send(app, item_of(GTK_WIDGET(d)), json_node_init_string(json_node_alloc(), values[i]));
}
static gboolean page_slid(gpointer p) {
  GtkRange *r = p;
  App *app = g_object_get_data(G_OBJECT(r), "app");
  g_object_steal_data(G_OBJECT(r), "timer");
  page_send(app, item_of(GTK_WIDGET(r)), json_node_init_double(json_node_alloc(), gtk_range_get_value(r)));
  return G_SOURCE_REMOVE;
}
static void on_page_slide(GtkRange *r, App *app) {
  g_object_set_data_full(G_OBJECT(r), "timer", NULL, NULL);
  g_object_set_data_full(G_OBJECT(r), "timer", GUINT_TO_POINTER(g_timeout_add(200, page_slid, r)), drop_timer);
}
/* an entry sends on Enter, and when left if it was changed */
static void commit_entry(GtkWidget *e, App *app, gboolean entered) {
  JsonObject *item = item_of(e);
  char *text = g_strdup(gtk_editable_get_text(GTK_EDITABLE(e)));
  if (strcmp(text, str(item, "value")) || (entered && !*str(item, "value"))) {
    gtk_editable_set_text(GTK_EDITABLE(e), str(item, "value"));
    page_send(app, item, json_node_init_string(json_node_alloc(), text));
  }
  g_free(text);
}
static void on_entry(GtkEntry *e, App *app) { commit_entry(GTK_WIDGET(e), app, TRUE); }
static void on_entry_left(GtkEventControllerFocus *f, App *app) {
  GtkWidget *e = gtk_event_controller_get_widget(GTK_EVENT_CONTROLLER(f));
  if (gtk_widget_get_root(e)) commit_entry(e, app, FALSE);
}

static GtkWidget *page_widget(App *app, JsonObject *item) {
  const char *kind = str(item, "kind"), *text = str(item, "label");
  if (!strcmp(kind, "head")) {
    GtkWidget *l = label(str(item, "text"), "heading");
    gtk_widget_set_margin_top(l, 8);
    return l;
  }
  if (!strcmp(kind, "note")) {
    GtkWidget *l = label(str(item, "text"), json_object_has_member(item, "strong") && json_object_get_boolean_member(item, "strong") ? "heading" : "dim-label");
    gtk_label_set_selectable(GTK_LABEL(l), FALSE);
    return l;
  }
  if (!strcmp(kind, "row")) {
    GtkWidget *line = row();
    if (*str(item, "color")) gtk_box_append(GTK_BOX(line), swatch(app, str(item, "color")));
    gtk_box_append(GTK_BOX(line), cut(text));
    JsonArray *values = arr(item, "values");
    for (guint i = 0; i < json_array_get_length(values); i++) gtk_box_append(GTK_BOX(line), figure(json_array_get_string_element(values, i)));
    if (!*str(item, "open")) return line;
    GtkWidget *b = gtk_button_new();
    gtk_button_set_child(GTK_BUTTON(b), line);
    gtk_box_append(GTK_BOX(line), gtk_image_new_from_icon_name("go-next-symbolic"));
    gtk_widget_add_css_class(b, "flat");
    keep_item(b, item);
    g_signal_connect(b, "clicked", G_CALLBACK(on_page_button), app);
    return b;
  }
  if (!strcmp(kind, "button")) {
    GtkWidget *b = gtk_button_new();
    GtkWidget *l = label(text, NULL);
    gtk_label_set_xalign(GTK_LABEL(l), 0.5);
    gtk_button_set_child(GTK_BUTTON(b), l);
    gtk_widget_set_sensitive(b, !(json_object_has_member(item, "disabled") && json_object_get_boolean_member(item, "disabled")));
    keep_item(b, item);
    g_signal_connect(b, "clicked", G_CALLBACK(on_page_button), app);
    return b;
  }
  if (!strcmp(kind, "toggle")) {
    GtkWidget *b = gtk_check_button_new(), *line = row();
    if (*str(item, "color")) gtk_box_append(GTK_BOX(line), swatch(app, str(item, "color")));
    gtk_box_append(GTK_BOX(line), label(text, NULL));
    gtk_check_button_set_child(GTK_CHECK_BUTTON(b), line);
    gtk_check_button_set_active(GTK_CHECK_BUTTON(b), json_object_get_boolean_member(item, "value"));
    gtk_accessible_update_property(GTK_ACCESSIBLE(b), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
    keep_item(b, item);
    g_signal_connect(b, "toggled", G_CALLBACK(on_page_toggle), app);
    return b;
  }
  GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
  if (*text) gtk_box_append(GTK_BOX(box), label(text, "dim-label"));
  if (!strcmp(kind, "slider")) {
    GtkWidget *line = row();
    GtkWidget *r = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, num(item, "min"), num(item, "max"), num(item, "step"));
    gtk_range_set_value(GTK_RANGE(r), num(item, "value"));
    gtk_widget_set_hexpand(r, TRUE);
    GtkWidget *shown = figure(str(item, "display"));
    gtk_label_set_width_chars(GTK_LABEL(shown), 6);
    gtk_accessible_update_property(GTK_ACCESSIBLE(r), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
    keep_item(r, item);
    g_object_set_data(G_OBJECT(r), "app", app);
    g_signal_connect(r, "value-changed", G_CALLBACK(on_page_slide), app);
    gtk_box_append(GTK_BOX(line), r);
    gtk_box_append(GTK_BOX(line), shown);
    gtk_box_append(GTK_BOX(box), line);
    g_object_set_data(G_OBJECT(box), "range", r);
    g_object_set_data(G_OBJECT(box), "shown", shown);
    return box;
  }
  if (!strcmp(kind, "text")) {
    GtkWidget *e = gtk_entry_new();
    gtk_editable_set_text(GTK_EDITABLE(e), str(item, "value"));
    gtk_accessible_update_property(GTK_ACCESSIBLE(e), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
    keep_item(e, item);
    g_signal_connect(e, "activate", G_CALLBACK(on_entry), app);
    GtkEventController *focus = gtk_event_controller_focus_new();
    g_signal_connect(focus, "leave", G_CALLBACK(on_entry_left), app);
    gtk_widget_add_controller(e, focus);
    gtk_box_append(GTK_BOX(box), e);
    return box;
  }
  /* menu */
  JsonArray *options = arr(item, "options");
  guint n = json_array_get_length(options), now = GTK_INVALID_LIST_POSITION;
  char **labels = g_new0(char *, n + 1), **values = g_new0(char *, n + 1);
  for (guint i = 0; i < n; i++) {
    labels[i] = g_strdup(str(at(options, i), "label"));
    values[i] = g_strdup(str(at(options, i), "value"));
    if (!strcmp(values[i], str(item, "value"))) now = i;
  }
  GtkWidget *d = gtk_drop_down_new_from_strings((const char *const *)labels);
  g_strfreev(labels);
  ellipsize(GTK_DROP_DOWN(d));
  gtk_drop_down_set_selected(GTK_DROP_DOWN(d), now);
  if (n > 12) {
    gtk_drop_down_set_expression(GTK_DROP_DOWN(d), gtk_property_expression_new(GTK_TYPE_STRING_OBJECT, NULL, "string"));
    gtk_drop_down_set_enable_search(GTK_DROP_DOWN(d), TRUE);
  }
  gtk_accessible_update_property(GTK_ACCESSIBLE(d), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
  keep_item(d, item);
  g_object_set_data_full(G_OBJECT(d), "values", values, (GDestroyNotify)g_strfreev);
  g_signal_connect(d, "notify::selected", G_CALLBACK(on_page_drop), app);
  gtk_box_append(GTK_BOX(box), d);
  return box;
}

/* only what changed is rebuilt, so focus and scrolling stay put */
static void sync_items(App *app, JsonArray *items) {
  guint n = json_array_get_length(items);
  GtkWidget *before = NULL;
  for (guint i = 0; i < n; i++) {
    JsonObject *item = at(items, i);
    JsonNode *node = json_array_get_element(items, i);
    char *json = json_to_string(node, FALSE);
    Slot *slot = i < app->slots->len ? g_ptr_array_index(app->slots, i) : NULL;
    if (slot && !strcmp(slot->json, json)) {
      g_free(json);
      before = slot->w;
      continue;
    }
    GtkWidget *range = slot ? g_object_get_data(G_OBJECT(slot->w), "range") : NULL;
    if (range && !strcmp(str(item, "kind"), "slider") && !strcmp(str(item_of(range), "action"), str(item, "action")) &&
        !strcmp(str(item_of(range), "label"), str(item, "label"))) {
      /* a slider that only moved: it may still be in the hand */
      g_signal_handlers_block_by_func(range, on_page_slide, app);
      gtk_range_set_value(GTK_RANGE(range), num(item, "value"));
      g_signal_handlers_unblock_by_func(range, on_page_slide, app);
      gtk_label_set_text(GTK_LABEL(g_object_get_data(G_OBJECT(slot->w), "shown")), str(item, "display"));
      keep_item(range, item);
      g_free(slot->json);
      slot->json = json;
      before = slot->w;
      continue;
    }
    GtkWidget *w = page_widget(app, item);
    gtk_box_insert_child_after(GTK_BOX(app->items), w, before);
    if (slot) {
      gtk_box_remove(GTK_BOX(app->items), slot->w);
      g_free(slot->json);
    } else {
      slot = g_new0(Slot, 1);
      g_ptr_array_add(app->slots, slot);
    }
    slot->json = json;
    slot->w = w;
    before = w;
  }
  while (app->slots->len > n) {
    Slot *slot = g_ptr_array_index(app->slots, app->slots->len - 1);
    gtk_box_remove(GTK_BOX(app->items), slot->w);
    g_ptr_array_remove_index(app->slots, app->slots->len - 1);
  }
}
static void clear_items(App *app) {
  empty(app->items);
  g_ptr_array_set_size(app->slots, 0);
}

static gboolean on_tick(gpointer p) {
  App *app = p;
  JsonNode *out = engine_page_do(app->ea, "ui.tick", NULL);
  if (out) json_node_unref(out);
  refresh(app);
  return G_SOURCE_CONTINUE;
}
static void set_tick(App *app, guint ms) {
  if (ms == app->tick_ms) return;
  if (app->tick) g_source_remove(app->tick);
  app->tick = ms ? g_timeout_add(ms, on_tick, app) : 0;
  app->tick_ms = ms;
}
/* the open page's controls; the engine shows its result (the night's count, Simulate's average) as a side effect */
static void fill_page(App *app) {
  char *text = engine_call(app->ea, "page", app->page ? app->page : "", NULL);
  JsonNode *root = *text ? json_from_string(text, NULL) : NULL;
  g_free(text);
  app->paint = FALSE;
  if (app->page && root && JSON_NODE_HOLDS_OBJECT(root)) {
    JsonObject *o = json_node_get_object(root);
    gtk_label_set_text(GTK_LABEL(app->panel_title), str(o, "title"));
    g_free(app->back);
    app->back = g_strdup(str(o, "back"));
    gtk_button_set_label(GTK_BUTTON(app->panel_back), tr(app, *app->back ? "menu.back" : "ib.close"));
    app->paint = json_object_has_member(o, "paint");
    set_tick(app, json_object_has_member(o, "tick") ? (guint)num(o, "tick") : 0);
    sync_items(app, arr(o, "items"));
  } else {
    set_tick(app, 0);
  }
  gtk_widget_set_visible(app->zooms, app->paint);
  if (root) json_node_unref(root);
}

static void open_page(App *app, const char *id) {
  char *now = id && *id ? g_strdup(id) : NULL;
  g_free(app->page);
  app->page = now;
  clear_items(app);
  app->zoom = 1, app->panx = app->pany = 0;
  set_tick(app, 0);
  arrange(app);
  changed(app);
}
static void on_back(GtkButton *b, App *app) { open_page(app, app->back); }
static void on_menu_pick(GtkButton *b, App *app) {
  gtk_menu_button_popdown(GTK_MENU_BUTTON(app->menu));
  open_page(app, g_object_get_data(G_OBJECT(b), "page"));
}
/* the screens there are now (tickets and the night need the presidency) */
static void fill_menu(App *app) {
  GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2);
  JsonNode *root = engine_json(app->ea, "menu", NULL);
  JsonArray *entries = root && JSON_NODE_HOLDS_ARRAY(root) ? json_node_get_array(root) : NULL;
  for (guint i = 0; entries && i < json_array_get_length(entries); i++) {
    GtkWidget *b = gtk_button_new_with_label(str(at(entries, i), "label"));
    gtk_widget_add_css_class(b, "flat");
    g_object_set_data_full(G_OBJECT(b), "page", g_strdup(str(at(entries, i), "id")), g_free);
    g_signal_connect(b, "clicked", G_CALLBACK(on_menu_pick), app);
    gtk_box_append(GTK_BOX(box), b);
  }
  GtkWidget *pop = gtk_popover_new();
  gtk_popover_set_child(GTK_POPOVER(pop), box);
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(app->menu), pop);
  if (root) json_node_unref(root);
}

/* Neo: a tile a party across the top */
static void fill_tiles(App *app) {
  empty(app->tiles);
  if (app->layout != LAY_NEO) return;
  JsonNode *root = engine_json(app->ea, "results", NULL);
  if (!root) return;
  JsonArray *parties = arr(json_node_get_object(root), "parties");
  int n = 0;
  for (guint j = 0; j < json_array_get_length(parties) && n < 8; j++) {
    JsonObject *p = at(parties, j);
    if (!json_object_get_boolean_member(p, "onBallot") || num(p, "seats") == 0) continue;
    GtkWidget *tile = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2), *name = row();
    gtk_widget_add_css_class(tile, "card");
    gtk_widget_add_css_class(tile, "tile");
    gtk_widget_set_hexpand(tile, TRUE);
    char *seats = engine_format(app->ea, "num", num(p, "seats"), 0), *vote = engine_format(app->ea, "pct", num(p, "vote"), 1);
    gtk_box_append(GTK_BOX(name), swatch(app, str(p, "color")));
    gtk_box_append(GTK_BOX(name), cut(str(p, "short")));
    gtk_box_append(GTK_BOX(name), figure(vote));
    gtk_box_append(GTK_BOX(tile), name);
    gtk_box_append(GTK_BOX(tile), label(seats, "huge"));
    gtk_box_append(GTK_BOX(app->tiles), tile);
    g_free(seats);
    g_free(vote);
    n++;
  }
  json_node_unref(root);
}
/* Command: what's been typed and answered, over the prompt */
static void fill_log(App *app) {
  if (app->layout != LAY_COMMAND) return;
  JsonNode *root = engine_json(app->ea, "page", "command");
  if (root && JSON_NODE_HOLDS_OBJECT(root)) {
    JsonArray *items = arr(json_node_get_object(root), "items");
    gtk_label_set_text(GTK_LABEL(app->log), str(at(items, 0), "text"));
  }
  if (root) json_node_unref(root);
}
/* Tab completes, ↑ and ↓ recall */
static gboolean on_command_key(GtkEventControllerKey *c, guint key, guint code, GdkModifierType mods, App *app) {
  if (key != GDK_KEY_Tab && key != GDK_KEY_Up && key != GDK_KEY_Down) return FALSE;
  GtkEditable *e = GTK_EDITABLE(gtk_event_controller_get_widget(GTK_EVENT_CONTROLLER(c)));
  JsonNode *out = key == GDK_KEY_Tab ? engine_page_do(app->ea, "ui.complete", json_node_init_string(json_node_alloc(), gtk_editable_get_text(e)))
                                     : engine_page_do(app->ea, "ui.recall", json_node_init_int(json_node_alloc(), key == GDK_KEY_Up ? -1 : 1));
  if (out && JSON_NODE_HOLDS_OBJECT(out)) {
    gtk_editable_set_text(e, str(json_node_get_object(out), "text"));
    gtk_editable_set_position(e, -1);
  }
  if (out) json_node_unref(out);
  return TRUE;
}
static void on_command(GtkEntry *e, App *app) {
  JsonObject *item = json_object_new();
  json_object_set_string_member(item, "action", "ui.command");
  char *line = g_strdup(gtk_editable_get_text(GTK_EDITABLE(e)));
  gtk_editable_set_text(GTK_EDITABLE(e), "");
  page_send(app, item, json_node_init_string(json_node_alloc(), line));
  g_free(line);
  json_object_unref(item);
}

/* the map alone, after a stroke of the brush */
static void remap(App *app) {
  map_free(app->map);
  app->map = app->paint ? map_borders(app->cache) : map_build(app->cache);
  gtk_widget_set_visible(app->drawing, app->map->shapes->len > 0);
  gtk_widget_queue_draw(app->drawing);
}

static void refresh(App *app) {
  if (read_prefs(app)) {
    if (kept) g_hash_table_remove_all(kept);
    for (int i = 0; i < nameds; i++) name_one(app, i);
    arrange(app);
  }
  GtkWidget *stack = g_object_get_data(G_OBJECT(app->settings), "stack");
  if (stack) g_object_set_data(G_OBJECT(app->settings), "tab", GINT_TO_POINTER(atoi(gtk_stack_get_visible_child_name(GTK_STACK(stack)))));
  if (app->page) {
    fill_page(app);
  } else {
    fill_page(app); /* closes whatever was open */
    fill_log(app);
  }
  remap(app);
  gtk_widget_set_visible(app->headline, !app->paint);
  gtk_widget_set_visible(app->sub, !app->paint);
  if (!app->page) {
    fill_settings(app);
    fill_tiles(app);
  }
  fill_results(app);
  fill_menu(app);
  JsonNode *state = engine_json(app->ea, "state", NULL);
  if (state) {
    gtk_widget_set_sensitive(app->undo, json_object_get_boolean_member(json_node_get_object(state), "canUndo"));
    json_node_unref(state);
  }
}

/* ── layouts ── */
static GtkWidget *scrolled(GtkWidget *child, int width, int height) {
  GtkWidget *s = gtk_scrolled_window_new();
  gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(s), child);
  if (width) gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(s), GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);
  if (height) gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(s), GTK_POLICY_AUTOMATIC, GTK_POLICY_NEVER);
  gtk_widget_set_size_request(s, width ? width : -1, height ? height : -1);
  if (height) gtk_scrolled_window_set_propagate_natural_height(GTK_SCROLLED_WINDOW(s), TRUE);
  return s;
}
/* the settings, map and results outlive the arrangement holding them */
static void unparent(GtkWidget *w) {
  GtkWidget *p = gtk_widget_get_parent(w);
  if (!p) return;
  if (GTK_IS_VIEWPORT(p)) gtk_viewport_set_child(GTK_VIEWPORT(p), NULL);
  else gtk_box_remove(GTK_BOX(p), w);
}

static void arrange(App *app) {
  GtkWidget *middle = gtk_widget_get_parent(app->drawing) ? gtk_widget_get_parent(app->drawing) : NULL;
  if (middle) {
    gtk_box_remove(GTK_BOX(middle), app->headline);
    gtk_box_remove(GTK_BOX(middle), app->sub);
    gtk_box_remove(GTK_BOX(middle), app->drawing);
  }
  unparent(app->settings);
  unparent(app->results);
  unparent(app->panel);
  unparent(app->tiles);
  GtkWidget *prompt = g_object_get_data(G_OBJECT(app->body), "prompt");
  if (prompt) unparent(prompt);
  empty(app->body);

  gtk_orientable_set_orientation(GTK_ORIENTABLE(app->settings), app->layout == LAY_CLASSIC ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL);
  gtk_box_set_spacing(GTK_BOX(app->settings), app->layout == LAY_RIBBON ? 8 : 16);
  middle = gtk_box_new(GTK_ORIENTATION_VERTICAL, 4);
  gtk_widget_set_hexpand(middle, TRUE);
  gtk_widget_set_vexpand(middle, TRUE);
  gtk_box_append(GTK_BOX(middle), app->headline);
  gtk_box_append(GTK_BOX(middle), app->sub);
  gtk_box_append(GTK_BOX(middle), app->drawing);

  GtkWidget *across = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 12);
  gtk_widget_set_vexpand(across, TRUE);
  if (app->page) { /* a screen of its own: its controls beside the map */
    gtk_box_append(GTK_BOX(across), app->panel);
    gtk_box_append(GTK_BOX(across), middle);
    gtk_box_append(GTK_BOX(app->body), across);
    return;
  }
  switch (app->layout) {
  case LAY_NEO: /* the parties across the top, then settings, map and the closest races */
    gtk_box_append(GTK_BOX(app->body), app->tiles);
    gtk_box_append(GTK_BOX(across), scrolled(app->settings, 270, 0));
    gtk_box_append(GTK_BOX(across), middle);
    gtk_box_append(GTK_BOX(across), scrolled(app->results, 300, 0));
    break;
  case LAY_COMMAND: /* map and results over the command line */
    gtk_box_append(GTK_BOX(across), middle);
    gtk_box_append(GTK_BOX(across), scrolled(app->results, 330, 0));
    break;
  case LAY_MAC: /* settings, map, results */
    gtk_box_append(GTK_BOX(across), scrolled(app->settings, 270, 0));
    gtk_box_append(GTK_BOX(across), middle);
    gtk_box_append(GTK_BOX(across), scrolled(app->results, 330, 0));
    break;
  case LAY_BALLOT: /* map with the results under it, the ballot at the right */
  {
    GtkWidget *left = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
    gtk_widget_set_hexpand(left, TRUE);
    gtk_box_append(GTK_BOX(left), middle);
    GtkWidget *under = scrolled(app->results, 0, 0);
    gtk_widget_set_size_request(under, -1, 260);
    gtk_box_append(GTK_BOX(left), under);
    gtk_box_append(GTK_BOX(across), left);
    gtk_box_append(GTK_BOX(across), scrolled(app->settings, 320, 0));
    break;
  }
  default: /* Ribbon and Classic: the settings across the top */
  {
    GtkWidget *top = scrolled(app->settings, 0, 0);
    gtk_widget_set_vexpand(top, FALSE);
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(top), GTK_POLICY_AUTOMATIC, GTK_POLICY_AUTOMATIC);
    gtk_scrolled_window_set_propagate_natural_height(GTK_SCROLLED_WINDOW(top), TRUE);
    gtk_scrolled_window_set_max_content_height(GTK_SCROLLED_WINDOW(top), 230);
    gtk_box_append(GTK_BOX(app->body), top);
    gtk_box_append(GTK_BOX(app->body), gtk_separator_new(GTK_ORIENTATION_HORIZONTAL));
    gtk_box_append(GTK_BOX(across), middle);
    gtk_box_append(GTK_BOX(across), scrolled(app->results, 330, 0));
  }
  }
  gtk_box_append(GTK_BOX(app->body), across);
  if (app->layout == LAY_COMMAND) gtk_box_append(GTK_BOX(app->body), prompt);
}

/* ── the window ── */
static void act_again(GtkButton *b, App *app) { engine_act(app->ea, "mac.resimulate", NULL); changed(app); }
static void act_undo(GtkButton *b, App *app) { engine_act(app->ea, "undo", NULL); changed(app); }
static void act_reset(GtkButton *b, App *app) { engine_act(app->ea, "reset", NULL); changed(app); }
static void act_copy(GtkButton *b, App *app) {
  char *code = engine_call(app->ea, "shareCode", NULL);
  gdk_clipboard_set_text(gtk_widget_get_clipboard(GTK_WIDGET(b)), code);
  g_free(code);
}
static void pasted(GObject *clip, GAsyncResult *res, gpointer p) {
  App *app = p;
  char *code = gdk_clipboard_read_text_finish(GDK_CLIPBOARD(clip), res, NULL);
  if (!code) return;
  char *ok = engine_call(app->ea, "loadCode", code, NULL);
  if (strcmp(ok, "true")) {
    GtkAlertDialog *d = gtk_alert_dialog_new("%s", tr(app, "mac.badCode"));
    gtk_alert_dialog_show(d, app->window);
    g_object_unref(d);
  }
  changed(app);
  g_free(ok);
  g_free(code);
}
static void act_paste(GtkButton *b, App *app) { gdk_clipboard_read_text_async(gtk_widget_get_clipboard(GTK_WIDGET(b)), NULL, pasted, app); }

static GtkWidget *command(App *app, const char *key, GCallback f) {
  GtkWidget *b = gtk_button_new();
  name_by(app, b, key, NAMED_LABEL);
  g_signal_connect(b, "clicked", f, app);
  return b;
}

static const char *STYLE =
  ".section{padding:2px 0;} .swatch{border-radius:2px;} .numeric{font-feature-settings:'tnum';}"
  ".headline{font-size:1.5em;font-weight:800;} .tile{padding:8px 12px;} .huge{font-size:2.2em;font-weight:800;font-feature-settings:'tnum';}"
  ".log{font-family:monospace;padding:8px;}";

static void activate(GtkApplication *gapp, App *app) {
  app->window = GTK_WINDOW(gtk_application_window_new(gapp));
  gtk_window_set_title(app->window, "Electoral Abomination");
  gtk_window_set_default_size(app->window, 1280, 800);

  app->provider = gtk_css_provider_new();
  app->css = g_string_new(STYLE);
  gtk_css_provider_load_from_string(app->provider, app->css->str);
  gtk_style_context_add_provider_for_display(gdk_display_get_default(), GTK_STYLE_PROVIDER(app->provider), GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);

  GtkWidget *bar = gtk_header_bar_new();
  gtk_header_bar_pack_start(GTK_HEADER_BAR(bar), command(app, "mac.resimulate", G_CALLBACK(act_again)));
  app->undo = command(app, "foot.undo", G_CALLBACK(act_undo));
  gtk_header_bar_pack_start(GTK_HEADER_BAR(bar), app->undo);
  gtk_header_bar_pack_start(GTK_HEADER_BAR(bar), command(app, "tty.reset", G_CALLBACK(act_reset)));
  gtk_header_bar_pack_end(GTK_HEADER_BAR(bar), command(app, "mac.pasteCode", G_CALLBACK(act_paste)));
  gtk_header_bar_pack_end(GTK_HEADER_BAR(bar), command(app, "mac.copyCode", G_CALLBACK(act_copy)));
  app->menu = gtk_menu_button_new();
  gtk_menu_button_set_icon_name(GTK_MENU_BUTTON(app->menu), "open-menu-symbolic");
  name_by(app, app->menu, "menu.title", NAMED_TIP);
  gtk_header_bar_pack_start(GTK_HEADER_BAR(bar), app->menu);
  gtk_window_set_titlebar(app->window, bar);

  app->settings = gtk_box_new(GTK_ORIENTATION_VERTICAL, 16);
  app->results = gtk_box_new(GTK_ORIENTATION_VERTICAL, 4);
  app->headline = label("", "headline");
  app->sub = label("", "dim-label");
  app->drawing = gtk_drawing_area_new();
  gtk_widget_set_vexpand(app->drawing, TRUE);
  gtk_widget_set_size_request(app->drawing, 320, 220);
  name_by(app, app->drawing, "map.region", NAMED_SPOKEN);
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(app->drawing), draw_map, app, NULL);
  GtkGesture *click = gtk_gesture_click_new();
  g_signal_connect(click, "released", G_CALLBACK(on_click), app);
  gtk_widget_add_controller(app->drawing, GTK_EVENT_CONTROLLER(click));
  GtkGesture *drag = gtk_gesture_drag_new(), *pan = gtk_gesture_drag_new();
  gtk_gesture_single_set_button(GTK_GESTURE_SINGLE(pan), GDK_BUTTON_SECONDARY);
  g_signal_connect(drag, "drag-begin", G_CALLBACK(on_drag), app);
  g_signal_connect(drag, "drag-update", G_CALLBACK(on_drag_move), app);
  g_signal_connect(drag, "drag-end", G_CALLBACK(on_drag_end), app);
  g_signal_connect(pan, "drag-begin", G_CALLBACK(on_pan_begin), app);
  g_signal_connect(pan, "drag-update", G_CALLBACK(on_pan), app);
  GtkEventController *motion = gtk_event_controller_motion_new(), *scroll = gtk_event_controller_scroll_new(GTK_EVENT_CONTROLLER_SCROLL_VERTICAL);
  g_signal_connect(motion, "motion", G_CALLBACK(on_motion), app);
  g_signal_connect(scroll, "scroll", G_CALLBACK(on_scroll), app);
  gtk_widget_add_controller(app->drawing, GTK_EVENT_CONTROLLER(drag));
  gtk_widget_add_controller(app->drawing, GTK_EVENT_CONTROLLER(pan));
  gtk_widget_add_controller(app->drawing, motion);
  gtk_widget_add_controller(app->drawing, scroll);

  /* the open screen: its title and Back, then its controls */
  app->slots = g_ptr_array_new_with_free_func(slot_free);
  app->zoom = 1;
  app->items = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
  gtk_widget_set_margin_end(app->items, 8);
  app->panel = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
  GtkWidget *head = row();
  app->panel_back = gtk_button_new_with_label("");
  g_signal_connect(app->panel_back, "clicked", G_CALLBACK(on_back), app);
  app->panel_title = label("", "title-4");
  gtk_widget_set_hexpand(app->panel_title, TRUE);
  gtk_box_append(GTK_BOX(head), app->panel_title);
  gtk_box_append(GTK_BOX(head), app->panel_back);
  gtk_box_append(GTK_BOX(app->panel), head);
  app->zooms = row();
  const struct { const char *icon, *key; GCallback f; } z[] = { { "zoom-in-symbolic", "bd.zoomIn", G_CALLBACK(zoom_in) }, { "zoom-out-symbolic", "bd.zoomOut", G_CALLBACK(zoom_out) }, { "zoom-fit-best-symbolic", "bd.fit", G_CALLBACK(zoom_fit) } };
  for (int i = 0; i < 3; i++) {
    GtkWidget *b = gtk_button_new_from_icon_name(z[i].icon);
    name_by(app, b, z[i].key, NAMED_TIP);
    g_signal_connect(b, "clicked", z[i].f, app);
    gtk_box_append(GTK_BOX(app->zooms), b);
  }
  gtk_box_append(GTK_BOX(app->panel), app->zooms);
  GtkWidget *list = scrolled(app->items, 380, 0);
  gtk_widget_set_vexpand(list, TRUE);
  gtk_box_append(GTK_BOX(app->panel), list);
  gtk_widget_set_hexpand(app->panel, FALSE);
  app->tiles = row();
  /* ours, whichever box holds them */
  g_object_ref_sink(app->panel);
  g_object_ref_sink(app->tiles);
  g_object_ref_sink(app->settings);
  g_object_ref_sink(app->results);
  g_object_ref_sink(app->drawing);
  g_object_ref_sink(app->headline);
  g_object_ref_sink(app->sub);

  app->body = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
  GtkWidget *prompt = gtk_box_new(GTK_ORIENTATION_VERTICAL, 4), *entry = gtk_entry_new();
  app->log = label("", "log");
  gtk_label_set_yalign(GTK_LABEL(app->log), 1);
  GtkWidget *logs = scrolled(app->log, 0, 0);
  gtk_widget_set_size_request(logs, -1, 150);
  gtk_widget_add_css_class(logs, "card");
  name_by(app, entry, "cli.prompt", NAMED_PLACEHOLDER);
  g_signal_connect(entry, "activate", G_CALLBACK(on_command), app);
  GtkEventController *keys = gtk_event_controller_key_new();
  gtk_event_controller_set_propagation_phase(keys, GTK_PHASE_CAPTURE);
  g_signal_connect(keys, "key-pressed", G_CALLBACK(on_command_key), app);
  gtk_widget_add_controller(entry, keys);
  gtk_box_append(GTK_BOX(prompt), logs);
  gtk_box_append(GTK_BOX(prompt), entry);
  g_object_ref_sink(prompt);
  g_object_set_data(G_OBJECT(app->body), "prompt", prompt);
  gtk_widget_set_margin_start(app->body, 12);
  gtk_widget_set_margin_end(app->body, 12);
  gtk_widget_set_margin_top(app->body, 10);
  gtk_widget_set_margin_bottom(app->body, 10);
  gtk_window_set_child(app->window, app->body);
  /* $EA_PAGE: a screen to open at once (parties, simulate, borders…) */
  app->page = g_strdup(g_getenv("EA_PAGE"));
  refresh(app); /* arranges too: nothing has been read yet */
  gtk_window_present(app->window);
}

int main(int argc, char **argv) {
  App app = { 0 };
  char *lang = engine_system_lang(), *data = engine_find_data();
  app.ea = engine_new(data, lang);
  g_free(lang);
  g_free(data);
  if (!app.ea) return 1;
  app.cache = map_cache_new(app.ea);
  GtkApplication *gapp = gtk_application_new("com.buildershedd.electoralabomination", G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(gapp, "activate", G_CALLBACK(activate), &app);
  int status = g_application_run(G_APPLICATION(gapp), argc, argv);
  g_object_unref(gapp);
  if (app.pending) g_source_remove(app.pending);
  map_free(app.map);
  map_cache_free(app.cache);
  engine_free(app.ea);
  return status;
}
