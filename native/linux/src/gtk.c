/* The GTK 4 front: settings, map and results, in one of the app's layouts (Mac, Ribbon, Classic, Ballot). */
#include "map.h"
#include <gtk/gtk.h>
#include <string.h>

typedef enum { LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAYS } Layout;
static const char *LAY_ID[LAYS] = { "mac", "ribbon", "classic", "ballot" };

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
} App;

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

/* the engine's translation of a key; the few are kept */
static const char *tr(App *app, const char *key) {
  static GHashTable *kept;
  if (!kept) kept = g_hash_table_new(g_str_hash, g_str_equal);
  char *v = g_hash_table_lookup(kept, key);
  if (!v) g_hash_table_insert(kept, (gpointer)key, v = engine_call(app->ea, "t", key, NULL));
  return v;
}
static void refresh(App *app);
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
  app->scale = MIN((width - 8) / m->width, (height - 8) / m->height);
  app->ox = (width - m->width * app->scale) / 2 - m->x * app->scale;
  app->oy = (height - m->height * app->scale) / 2 - m->y * app->scale;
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
}
static void on_click(GtkGestureClick *g, int n, double x, double y, App *app) {
  if (!app->map || app->scale <= 0) return;
  const char *place = map_place_at(app->map, (x - app->ox) / app->scale, (y - app->oy) / app->scale);
  if (!place) return;
  g_free(app->open);
  app->open = g_strdup(place);
  changed(app);
}

static void refresh(App *app) {
  GtkWidget *stack = g_object_get_data(G_OBJECT(app->settings), "stack");
  if (stack) g_object_set_data(G_OBJECT(app->settings), "tab", GINT_TO_POINTER(atoi(gtk_stack_get_visible_child_name(GTK_STACK(stack)))));
  map_free(app->map);
  app->map = map_build(app->cache);
  gtk_widget_set_visible(app->drawing, app->map->shapes->len > 0);
  gtk_widget_queue_draw(app->drawing);
  fill_settings(app);
  fill_results(app);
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
  switch (app->layout) {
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
}

static char *prefs_file(void) { return g_build_filename(g_get_user_config_dir(), "electoral-abomination-native", "layout", NULL); }
static void on_layout(GtkDropDown *d, GParamSpec *p, App *app) {
  app->layout = (Layout)MIN(gtk_drop_down_get_selected(d), LAYS - 1);
  char *f = prefs_file();
  g_file_set_contents(f, LAY_ID[app->layout], -1, NULL);
  g_free(f);
  arrange(app);
  changed(app);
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
  GtkWidget *b = gtk_button_new_with_label(tr(app, key));
  g_signal_connect(b, "clicked", f, app);
  return b;
}

static const char *STYLE =
  ".section{padding:2px 0;} .swatch{border-radius:2px;} .numeric{font-feature-settings:'tnum';}"
  ".headline{font-size:1.5em;font-weight:800;}";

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
  const char *names[LAYS + 1] = { tr(app, "lay.mac"), tr(app, "lay.ribbon"), tr(app, "lay.classic"), tr(app, "lay.ballot"), NULL };
  GtkWidget *lay = gtk_drop_down_new_from_strings(names);
  gtk_drop_down_set_selected(GTK_DROP_DOWN(lay), app->layout);
  gtk_widget_set_tooltip_text(lay, tr(app, "prefs.layout"));
  gtk_accessible_update_property(GTK_ACCESSIBLE(lay), GTK_ACCESSIBLE_PROPERTY_LABEL, tr(app, "prefs.layout"), -1);
  g_signal_connect(lay, "notify::selected", G_CALLBACK(on_layout), app);
  gtk_header_bar_pack_end(GTK_HEADER_BAR(bar), lay);
  gtk_header_bar_pack_end(GTK_HEADER_BAR(bar), command(app, "mac.pasteCode", G_CALLBACK(act_paste)));
  gtk_header_bar_pack_end(GTK_HEADER_BAR(bar), command(app, "mac.copyCode", G_CALLBACK(act_copy)));
  gtk_window_set_titlebar(app->window, bar);

  app->settings = gtk_box_new(GTK_ORIENTATION_VERTICAL, 16);
  app->results = gtk_box_new(GTK_ORIENTATION_VERTICAL, 4);
  app->headline = label("", "headline");
  app->sub = label("", "dim-label");
  app->drawing = gtk_drawing_area_new();
  gtk_widget_set_vexpand(app->drawing, TRUE);
  gtk_widget_set_size_request(app->drawing, 320, 220);
  gtk_accessible_update_property(GTK_ACCESSIBLE(app->drawing), GTK_ACCESSIBLE_PROPERTY_LABEL, tr(app, "map.region"), -1);
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(app->drawing), draw_map, app, NULL);
  GtkGesture *click = gtk_gesture_click_new();
  g_signal_connect(click, "released", G_CALLBACK(on_click), app);
  gtk_widget_add_controller(app->drawing, GTK_EVENT_CONTROLLER(click));
  /* ours, whichever box holds them */
  g_object_ref_sink(app->settings);
  g_object_ref_sink(app->results);
  g_object_ref_sink(app->drawing);
  g_object_ref_sink(app->headline);
  g_object_ref_sink(app->sub);

  app->body = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
  gtk_widget_set_margin_start(app->body, 12);
  gtk_widget_set_margin_end(app->body, 12);
  gtk_widget_set_margin_top(app->body, 10);
  gtk_widget_set_margin_bottom(app->body, 10);
  gtk_window_set_child(app->window, app->body);
  arrange(app);
  refresh(app);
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
  char *f = prefs_file(), *saved = NULL;
  if (g_file_get_contents(f, &saved, NULL, NULL))
    for (int i = 0; i < LAYS; i++)
      if (!strcmp(g_strstrip(saved), LAY_ID[i])) app.layout = (Layout)i;
  g_free(saved);
  g_free(f);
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
