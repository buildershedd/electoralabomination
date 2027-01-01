/* The GTK front, on libadwaita, arranged as the web app is in its Adwaita look: a welcome window with one map at a
 * time, then a header bar over a ballot sidebar and a page of results. Preferences is a page of its own; the
 * editors are dialogs, except the ones that work on the map, which take the sidebar's place. Everything shown
 * comes from the engine (mac/core); nothing is computed here. */
#include "intro.h"
#include "update.h"
#include "map.h"
#include "world.h"
#include <adwaita.h>
#include <math.h>
#include <string.h>

typedef enum { LAY_THEME, LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAY_NEO, LAY_COMMAND, LAYS } Layout;
static const char *LAY_ID[LAYS] = { "theme", "mac", "ribbon", "classic", "ballot", "neo", "command" };

typedef struct {
  Engine *ea;
  MapCache *cache;
  Map *map;
  GtkWindow *window;
  AdwHeaderBar *bar;
  GtkWidget *stack;     /* "start", "editor", "prefs" */
  GtkWidget *start, *prefs_page, *editor;
  GtkWidget *side, *settings, *parties, *main, *tiles, *log, *entry, *prompt;
  GtkWidget *finding, *winner, *headline, *sub, *seatbar, *buttons, *mapsec, *mapcol, *maptools, *mapcard, *drawing, *zooms, *aside, *lower;
  GtkWidget *menu, *undo, *hide;
  GtkWidget *headed[8]; /* what's in the header bar now */
  int nheaded;
  Layout layout;
  gboolean hidden;      /* the sidebar */
  gboolean canvass_open, model_open;
  char *open;           /* the place shown beside the map, or null */
  guint pending;        /* a rebuild waiting for the loop */
  GString *css;
  GtkCssProvider *provider;
  double scale, ox, oy; /* map frame → widget, as last drawn */
  char *page;           /* the screen that's open, or null */
  char *back;           /* where its Back button goes ("" closes it) */
  GtkWidget *panel, *panel_title, *panel_back, *items;
  AdwDialog *dialog;    /* holds the panel, for the screens that don't work on the map */
  GPtrArray *slots;     /* Slot: the open page's widgets */
  guint tick, tick_ms, redraw;
  gboolean paint;       /* the borders editor: the pointer paints the map */
  double zoom, panx, pany, fromx, fromy;
  int last[3];          /* the shape last painted */
  char *prefs;          /* EA.prefs() as last read */
  JsonNode *screen;     /* EA.screen() for this refresh */
  JsonNode *results;    /* EA.results() for this refresh */
  World *world;         /* the results map (world.c); `map` is the borders editor's */
  guint choice;         /* the start screen's map */
  guint card_timer;     /* asks for Weekly Elections' card again */
  char *card;           /* the card as drawn */
  char *data;           /* the app's resources */
  GtkWidget *over, *cover, *screen_area, *sound_button, *play_button; /* the intro film, over everything */
  Intro *intro;
  guint frames;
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
static void remap(App *app);
static void arrange(App *app);
static void open_page(App *app, const char *id);
static void slot_free(gpointer p) {
  Slot *s = p;
  g_free(s->json);
  g_free(s);
}
static void fill_header(App *app);
static void show_view(App *app, const char *name);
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

/* ── small widgets ── */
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
static GtkWidget *row(void) { return gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8); }
static GtkWidget *column(int spacing) { return gtk_box_new(GTK_ORIENTATION_VERTICAL, spacing); }
static GtkWidget *card(int spacing) {
  GtkWidget *c = column(spacing);
  gtk_widget_add_css_class(c, "card");
  gtk_widget_add_css_class(c, "pad");
  return c;
}
/* a party's colour: one CSS class a colour */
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

/* a face in a circle, or a party's one-colour symbol in white on its colour (core.ts, picture) */
typedef struct {
  cairo_surface_t *image;
  double r, g, b;
  gboolean face, ringed;
  char *text;
} Portrait;
static void portrait_free(gpointer data) {
  Portrait *p = data;
  if (p->image) cairo_surface_destroy(p->image);
  g_free(p->text);
  g_free(p);
}
static cairo_surface_t *portrait_image(App *app, const char *src) {
  GdkTexture *t = NULL;
  if (g_str_has_prefix(src, "data:")) {
    const char *comma = strchr(src, ',');
    if (!comma) return NULL;
    gsize n = 0;
    guchar *raw = g_base64_decode(comma + 1, &n);
    GBytes *bytes = g_bytes_new_take(raw, n);
    t = gdk_texture_new_from_bytes(bytes, NULL);
    g_bytes_unref(bytes);
  } else if (*src) {
    char *file = g_build_filename(app->data, "data", src, NULL);
    t = gdk_texture_new_from_filename(file, NULL);
    g_free(file);
  }
  if (!t) return NULL;
  cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, gdk_texture_get_width(t), gdk_texture_get_height(t));
  gdk_texture_download(t, cairo_image_surface_get_data(s), cairo_image_surface_get_stride(s));
  cairo_surface_mark_dirty(s);
  g_object_unref(t);
  return s;
}
static void draw_portrait(GtkDrawingArea *area, cairo_t *cr, int w, int h, gpointer data) {
  Portrait *p = data;
  double n = MIN(w, h);
  cairo_translate(cr, (w - n) / 2, (h - n) / 2);
  if (p->ringed) { /* white, then the party's colour, round the face: it stands on a map */
    double ring = MAX(1.5, n * 0.06);
    cairo_arc(cr, n / 2, n / 2, n / 2, 0, 2 * G_PI);
    cairo_set_source_rgb(cr, 1, 1, 1);
    cairo_fill(cr);
    cairo_arc(cr, n / 2, n / 2, n / 2 - ring * 0.6, 0, 2 * G_PI);
    cairo_set_source_rgb(cr, p->r, p->g, p->b);
    cairo_fill(cr);
    cairo_translate(cr, ring * 1.6, ring * 1.6);
    n -= ring * 3.2;
  }
  cairo_arc(cr, n / 2, n / 2, n / 2, 0, 2 * G_PI);
  cairo_clip(cr);
  cairo_set_source_rgb(cr, p->r, p->g, p->b);
  cairo_paint(cr);
  int iw = p->image ? cairo_image_surface_get_width(p->image) : 0, ih = p->image ? cairo_image_surface_get_height(p->image) : 0;
  if (iw > 0 && ih > 0 && p->face) {
    double k = MAX(n / iw, n / ih);
    cairo_translate(cr, (n - iw * k) / 2, (n - ih * k) / 4); /* a little high: the face is */
    cairo_scale(cr, k, k);
    cairo_set_source_surface(cr, p->image, 0, 0);
    cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD);
    cairo_paint(cr);
  } else if (iw > 0 && ih > 0) {
    double k = MIN(n * 0.72 / iw, n * 0.72 / ih);
    cairo_translate(cr, (n - iw * k) / 2, (n - ih * k) / 2);
    cairo_scale(cr, k, k);
    cairo_set_source_rgb(cr, 1, 1, 1);
    cairo_mask_surface(cr, p->image, 0, 0);
  } else {
    PangoLayout *l = gtk_widget_create_pango_layout(GTK_WIDGET(area), p->text);
    char *font = g_strdup_printf("Sans Bold %dpx", MAX(8, (int)(n * 0.3)));
    PangoFontDescription *d = pango_font_description_from_string(font);
    pango_font_description_set_absolute_size(d, MAX(8, n * 0.3) * PANGO_SCALE);
    pango_layout_set_font_description(l, d);
    int tw = 0, th = 0;
    pango_layout_get_pixel_size(l, &tw, &th);
    cairo_set_source_rgb(cr, 1, 1, 1);
    cairo_move_to(cr, (n - tw) / 2.0, (n - th) / 2.0);
    pango_cairo_show_layout(cr, l);
    pango_font_description_free(d);
    g_free(font);
    g_object_unref(l);
  }
}
/* `pic` is a core.ts Pic */
static GtkWidget *portrait_of(App *app, JsonObject *pic, int size) {
  Portrait *p = g_new0(Portrait, 1);
  p->image = portrait_image(app, str(pic, "src"));
  p->face = json_object_get_boolean_member(pic, "face");
  p->text = g_strdup(str(pic, "text"));
  map_colour(str(pic, "color"), &p->r, &p->g, &p->b);
  GtkWidget *w = gtk_drawing_area_new();
  gtk_drawing_area_set_content_width(GTK_DRAWING_AREA(w), size);
  gtk_drawing_area_set_content_height(GTK_DRAWING_AREA(w), size);
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(w), draw_portrait, p, portrait_free);
  g_object_set_data(G_OBJECT(w), "portrait", p);
  gtk_widget_set_valign(w, GTK_ALIGN_CENTER);
  gtk_widget_set_halign(w, GTK_ALIGN_CENTER);
  return w;
}
/* the picture `member` of `o` holds; NULL when there is none */
static GtkWidget *portrait(App *app, JsonObject *o, const char *member, int size) {
  JsonNode *node = o && json_object_has_member(o, member) ? json_object_get_member(o, member) : NULL;
  return node && JSON_NODE_HOLDS_OBJECT(node) ? portrait_of(app, json_node_get_object(node), size) : NULL;
}
static void spoken(GtkWidget *w, const char *name) {
  gtk_accessible_update_property(GTK_ACCESSIBLE(w), GTK_ACCESSIBLE_PROPERTY_LABEL, name, -1);
}
/* a button that does one of the engine's actions: {type, value?, party?} */
static void on_action(GtkButton *b, App *app) {
  g_free(engine_call(app->ea, "act", g_object_get_data(G_OBJECT(b), "json"), NULL));
  changed(app);
}
static char *action_json(const char *type, const char *party, JsonNode *value) {
  JsonObject *o = json_object_new();
  json_object_set_string_member(o, "type", type);
  if (party) json_object_set_string_member(o, "party", party);
  if (value) json_object_set_member(o, "value", value);
  JsonNode *n = json_node_init_object(json_node_alloc(), o);
  char *json = json_to_string(n, FALSE);
  json_node_unref(n);
  json_object_unref(o);
  return json;
}
static void send_action(App *app, const char *type, const char *party, JsonNode *value) {
  char *json = action_json(type, party, value);
  g_free(engine_call(app->ea, "act", json, NULL));
  g_free(json);
  changed(app);
}
static void on_page(GtkButton *b, App *app) { open_page(app, g_object_get_data(G_OBJECT(b), "page")); }
static GtkWidget *page_link(App *app, const char *text, const char *page) {
  GtkWidget *b = gtk_button_new_with_label(text);
  g_object_set_data_full(G_OBJECT(b), "page", g_strdup(page), g_free);
  g_signal_connect(b, "clicked", G_CALLBACK(on_page), app);
  return b;
}
static void drop_timer(gpointer p) { g_source_remove(GPOINTER_TO_UINT(p)); }
/* the language and layout chosen in Preferences; true if anything changed */
static gboolean read_prefs(App *app) {
  JsonNode *root = engine_json(app->ea, "prefs", NULL);
  if (!root) return FALSE;
  char *now = json_to_string(root, FALSE);
  gboolean changed_ = !app->prefs || strcmp(now, app->prefs);
  if (changed_) {
    JsonObject *p = json_node_get_object(root);
    for (int i = 0; i < LAYS; i++)
      if (!strcmp(str(p, "layout"), LAY_ID[i])) app->layout = (Layout)i;
    world_read_prefs(app->world, now);
    gtk_widget_set_default_direction(json_object_get_boolean_member(p, "rtl") ? GTK_TEXT_DIR_RTL : GTK_TEXT_DIR_LTR);
  }
  g_free(app->prefs);
  app->prefs = now;
  json_node_unref(root);
  return changed_;
}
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
/* ── the ballot sidebar, from EA.ballot() ── */
static void on_radio(GtkCheckButton *b, App *app) {
  if (!gtk_check_button_get_active(b)) return;
  engine_act(app->ea, g_object_get_data(G_OBJECT(b), "action"), g_object_get_data(G_OBJECT(b), "value"));
  changed(app);
}
/* a question's answers, in a card: two abreast where they're short */
static GtkWidget *radios(App *app, JsonObject *ctl) {
  JsonArray *options = arr(ctl, "options");
  guint n = json_array_get_length(options);
  int across = n > 3 ? 2 : 1;
  for (guint i = 0; i < n; i++)
    if (g_utf8_strlen(str(at(options, i), "label"), -1) > 12) across = 1;
  GtkWidget *grid = gtk_grid_new(), *group = NULL;
  gtk_grid_set_column_homogeneous(GTK_GRID(grid), TRUE);
  gtk_grid_set_column_spacing(GTK_GRID(grid), 8);
  gtk_widget_add_css_class(grid, "card");
  gtk_widget_add_css_class(grid, "answers");
  for (guint i = 0; i < n; i++) {
    JsonObject *o = at(options, i);
    GtkWidget *b = gtk_check_button_new(), *text = label(str(o, "label"), NULL);
    gtk_check_button_set_child(GTK_CHECK_BUTTON(b), text);
    spoken(b, str(o, "label"));
    if (*str(o, "desc")) gtk_widget_set_tooltip_text(b, str(o, "desc"));
    if (group) gtk_check_button_set_group(GTK_CHECK_BUTTON(b), GTK_CHECK_BUTTON(group));
    else group = b;
    gtk_check_button_set_active(GTK_CHECK_BUTTON(b), !strcmp(str(o, "value"), str(ctl, "value")));
    g_object_set_data_full(G_OBJECT(b), "action", g_strdup(str(ctl, "action")), g_free);
    g_object_set_data_full(G_OBJECT(b), "value", g_strdup(str(o, "value")), g_free);
    g_signal_connect(b, "toggled", G_CALLBACK(on_radio), app);
    gtk_grid_attach(GTK_GRID(grid), b, i % across, i / across, 1, 1);
  }
  return grid;
}
static void on_drop(GtkDropDown *d, GParamSpec *p, App *app) {
  char **values = g_object_get_data(G_OBJECT(d), "values");
  guint i = gtk_drop_down_get_selected(d);
  if (i == GTK_INVALID_LIST_POSITION) return;
  engine_act(app->ea, g_object_get_data(G_OBJECT(d), "action"), values[i]);
  changed(app);
}
static GtkWidget *dropdown(App *app, JsonArray *options, const char *value, const char *action, const char *name, const char *id_key) {
  guint n = json_array_get_length(options), now = 0;
  char **labels = g_new0(char *, n + 1), **values = g_new0(char *, n + 1);
  for (guint i = 0; i < n; i++) {
    labels[i] = g_strdup(str(at(options, i), "label"));
    values[i] = g_strdup(str(at(options, i), id_key));
    if (!strcmp(values[i], value)) now = i;
  }
  GtkWidget *d = gtk_drop_down_new_from_strings((const char *const *)labels);
  g_strfreev(labels);
  ellipsize(GTK_DROP_DOWN(d));
  gtk_drop_down_set_selected(GTK_DROP_DOWN(d), now);
  if (n > 12) {
    gtk_drop_down_set_expression(GTK_DROP_DOWN(d), gtk_property_expression_new(GTK_TYPE_STRING_OBJECT, NULL, "string"));
    gtk_drop_down_set_enable_search(GTK_DROP_DOWN(d), TRUE);
  }
  spoken(d, name);
  g_object_set_data_full(G_OBJECT(d), "action", g_strdup(action), g_free);
  g_object_set_data_full(G_OBJECT(d), "values", values, (GDestroyNotify)g_strfreev);
  g_signal_connect(d, "notify::selected", G_CALLBACK(on_drop), app);
  return d;
}
static void on_switch(GtkSwitch *s, GParamSpec *p, App *app) {
  const char *party = g_object_get_data(G_OBJECT(s), "party");
  if (party) send_action(app, g_object_get_data(G_OBJECT(s), "action"), party, NULL);
  else {
    engine_act_bool(app->ea, g_object_get_data(G_OBJECT(s), "action"), gtk_switch_get_active(s));
    changed(app);
  }
}
static GtkWidget *switch_of(App *app, gboolean on, const char *action, const char *party, const char *name) {
  GtkWidget *s = gtk_switch_new();
  gtk_switch_set_active(GTK_SWITCH(s), on);
  gtk_widget_set_valign(s, GTK_ALIGN_CENTER);
  spoken(s, name);
  g_object_set_data_full(G_OBJECT(s), "action", g_strdup(action), g_free);
  if (party) g_object_set_data_full(G_OBJECT(s), "party", g_strdup(party), g_free);
  g_signal_connect(s, "notify::active", G_CALLBACK(on_switch), app);
  return s;
}
/* sliders report every pixel: act once the hand rests */
static gboolean slid(gpointer p) {
  GtkRange *s = p;
  App *app = g_object_get_data(G_OBJECT(s), "app");
  g_object_steal_data(G_OBJECT(s), "timer");
  const char *party = g_object_get_data(G_OBJECT(s), "party");
  if (party) send_action(app, g_object_get_data(G_OBJECT(s), "action"), party, json_node_init_double(json_node_alloc(), gtk_range_get_value(s)));
  else {
    engine_act_number(app->ea, g_object_get_data(G_OBJECT(s), "action"), gtk_range_get_value(s));
    changed(app);
  }
  return G_SOURCE_REMOVE;
}
static void on_slide(GtkRange *s, App *app) {
  g_object_set_data_full(G_OBJECT(s), "timer", NULL, NULL);
  g_object_set_data_full(G_OBJECT(s), "timer", GUINT_TO_POINTER(g_timeout_add(250, slid, s)), drop_timer);
}
static GtkWidget *scale_of(App *app, double min, double max, double step, double value, const char *action, const char *party, const char *name) {
  GtkWidget *s = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, min, max, step);
  gtk_range_set_value(GTK_RANGE(s), value);
  gtk_widget_set_hexpand(s, TRUE);
  spoken(s, name);
  g_object_set_data_full(G_OBJECT(s), "action", g_strdup(action), g_free);
  if (party) g_object_set_data_full(G_OBJECT(s), "party", g_strdup(party), g_free);
  g_object_set_data(G_OBJECT(s), "app", app);
  g_signal_connect(s, "value-changed", G_CALLBACK(on_slide), app);
  return s;
}
static void on_start_screen(GtkButton *b, App *app) { show_view(app, "start"); }

static GtkWidget *control(App *app, JsonObject *ctl, JsonObject *sec) {
  const char *kind = str(ctl, "kind"), *text = str(ctl, "label");
  if (!strcmp(kind, "note")) return NULL;
  if (!strcmp(kind, "toggle")) {
    GtkWidget *line = row();
    gtk_widget_add_css_class(line, "card");
    gtk_widget_add_css_class(line, "pad");
    GtkWidget *l = label(text, NULL);
    gtk_widget_set_hexpand(l, TRUE);
    gtk_box_append(GTK_BOX(line), l);
    gtk_box_append(GTK_BOX(line), switch_of(app, json_object_get_boolean_member(ctl, "value"), str(ctl, "action"), NULL, text));
    return line;
  }
  /* which places vote: the map's name, and the start screen's maps */
  if (!strcmp(str(ctl, "action"), "map")) {
    JsonArray *options = arr(ctl, "options");
    const char *now = "";
    for (guint i = 0; i < json_array_get_length(options); i++)
      if (!strcmp(str(at(options, i), "value"), str(ctl, "value"))) now = str(at(options, i), "label");
    GtkWidget *line = row(), *b = gtk_button_new_with_label(tr(app, "menu.choose"));
    gtk_box_append(GTK_BOX(line), label(now, "heading"));
    g_signal_connect(b, "clicked", G_CALLBACK(on_start_screen), app);
    gtk_box_append(GTK_BOX(line), b);
    return line;
  }
  // (a ribbon has no room for long lists of radios: those are dropdowns there, as in the Qt window)
  if ((!strcmp(kind, "choice") || !strcmp(str(ctl, "action"), "voting")) && (app->layout != LAY_RIBBON || (json_object_has_member(ctl, "options") && json_array_get_length(arr(ctl, "options")) <= 3))) {
    GtkWidget *box = column(4);
    if (*text) gtk_box_append(GTK_BOX(box), label(text, "dim-label"));
    gtk_box_append(GTK_BOX(box), radios(app, ctl));
    return box;
  }
  GtkWidget *box = column(4);
  if (*text && strcmp(kind, "slider")) gtk_box_append(GTK_BOX(box), label(text, "dim-label"));
  if (!strcmp(kind, "slider")) {
    GtkWidget *in = card(0), *line = row();
    if (*text && strcmp(text, str(sec, "title"))) gtk_box_append(GTK_BOX(in), label(text, "dim-label"));
    gtk_box_append(GTK_BOX(line), scale_of(app, num(ctl, "min"), num(ctl, "max"), num(ctl, "step"), num(ctl, "value"), str(ctl, "action"), NULL, *text ? text : str(sec, "title")));
    gtk_box_append(GTK_BOX(line), figure(str(ctl, "display")));
    gtk_box_append(GTK_BOX(in), line);
    return in;
  }
  if (!strcmp(kind, "segmented")) {
    GtkWidget *line = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0), *group = NULL;
    gtk_widget_add_css_class(line, "linked");
    JsonArray *options = arr(ctl, "options");
    for (guint i = 0; i < json_array_get_length(options); i++) {
      JsonObject *o = at(options, i);
      GtkWidget *b = gtk_toggle_button_new_with_label(str(o, "label"));
      if (group) gtk_toggle_button_set_group(GTK_TOGGLE_BUTTON(b), GTK_TOGGLE_BUTTON(group));
      else group = b;
      gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(b), !strcmp(str(o, "value"), str(ctl, "value")));
      gtk_widget_set_hexpand(b, TRUE);
      char *json = action_json(str(ctl, "action"), NULL, json_node_init_string(json_node_alloc(), str(o, "value")));
      g_object_set_data_full(G_OBJECT(b), "json", json, g_free);
      g_signal_connect(b, "clicked", G_CALLBACK(on_action), app);
      gtk_box_append(GTK_BOX(line), b);
    }
    gtk_box_append(GTK_BOX(box), line);
    return box;
  }
  gtk_box_append(GTK_BOX(box), dropdown(app, arr(ctl, "options"), str(ctl, "value"), str(ctl, "action"), *text ? text : str(sec, "title"), "value"));
  return box;
}

/* Parties on the ballot: the slate, then each party with its switch, seats and swing */
static void fill_parties(App *app) {
  GtkWidget *host = app->parties;
  empty(host);
  JsonNode *root = engine_json(app->ea, "parties", NULL);
  if (!root) return;
  JsonObject *m = json_node_get_object(root);
  JsonObject *r = app->results ? json_node_get_object(app->results) : NULL;
  gtk_box_append(GTK_BOX(host), label(tr(app, "parties.q"), "heading"));
  gtk_box_append(GTK_BOX(host), dropdown(app, arr(m, "templates"), str(m, "template"), "template", tr(app, "tab.parties"), "id"));
  JsonArray *ps = arr(m, "parties");
  GtkWidget *list = column(0);
  gtk_widget_add_css_class(list, "card");
  for (guint i = 0; i < json_array_get_length(ps); i++) {
    JsonObject *p = at(ps, i);
    gboolean on = json_object_get_boolean_member(p, "onBallot");
    const char *id = str(p, "id");
    GtkWidget *item = column(2), *top = row(), *names = column(0);
    gtk_widget_add_css_class(item, "party");
    gtk_box_append(GTK_BOX(top), switch_of(app, on, "ballot", id, str(p, "name")));
    gtk_box_append(GTK_BOX(top), swatch(app, str(p, "color")));
    gtk_widget_set_hexpand(names, TRUE);
    gtk_box_append(GTK_BOX(names), cut(str(p, "name")));
    for (guint j = 0; r && on && j < json_array_get_length(arr(r, "parties")); j++) {
      JsonObject *q = at(arr(r, "parties"), j);
      if (strcmp(str(q, "id"), id)) continue;
      char *share = engine_format(app->ea, "pct", num(q, "vote"), 1), *votes = engine_format(app->ea, "fmt", num(q, "votes"), 0);
      char *line = num(q, "votes") > 0 ? g_strdup_printf("%s · %s", votes, share) : g_strdup(share);
      GtkWidget *l = cut(line);
      gtk_widget_add_css_class(l, "caption");
      gtk_widget_add_css_class(l, "dim-label");
      gtk_box_append(GTK_BOX(names), l);
      g_free(line);
      g_free(share);
      g_free(votes);
    }
    gtk_box_append(GTK_BOX(top), names);
    char *seats = engine_format(app->ea, "fmt", num(p, "seats"), 0), *page = g_strconcat("party:", id, NULL);
    if (on) gtk_box_append(GTK_BOX(top), figure(seats));
    GtkWidget *more = gtk_button_new_from_icon_name("go-next-symbolic");
    gtk_widget_add_css_class(more, "flat");
    spoken(more, str(p, "name"));
    g_object_set_data_full(G_OBJECT(more), "page", page, g_free);
    g_signal_connect(more, "clicked", G_CALLBACK(on_page), app);
    gtk_box_append(GTK_BOX(top), more);
    gtk_box_append(GTK_BOX(item), top);
    if (on) {
      GtkWidget *swing = row();
      for (int step = -1; step <= 1; step += 2) {
        GtkWidget *b = gtk_button_new_with_label(step < 0 ? "−" : "+");
        char *json = action_json("swing", id, json_node_init_double(json_node_alloc(), num(p, "swing") + step * 0.5));
        g_object_set_data_full(G_OBJECT(b), "json", json, g_free);
        g_signal_connect(b, "clicked", G_CALLBACK(on_action), app);
        spoken(b, str(p, "name"));
        gtk_box_append(GTK_BOX(swing), b);
        if (step < 0) gtk_box_append(GTK_BOX(swing), scale_of(app, -20, 20, 0.5, num(p, "swing"), "swing", id, str(p, "name")));
      }
      char *s = engine_format(app->ea, "signed", num(p, "swing"), 1);
      GtkWidget *f = figure(s);
      gtk_label_set_width_chars(GTK_LABEL(f), 5);
      gtk_box_append(GTK_BOX(swing), f);
      gtk_box_append(GTK_BOX(item), swing);
      g_free(s);
    }
    gtk_box_append(GTK_BOX(list), item);
    g_free(seats);
  }
  gtk_box_append(GTK_BOX(host), list);
  gtk_box_append(GTK_BOX(host), page_link(app, tr(app, "parties.add"), "parties"));
  json_node_unref(root);
}

/* the sections: down the sidebar, side by side across the top, or as tabs (the ribbon) */
static void fill_settings(App *app) {
  GtkWidget *host = app->settings;
  GtkWidget *old = g_object_get_data(G_OBJECT(host), "stack");
  if (old) g_object_set_data(G_OBJECT(host), "tab", GINT_TO_POINTER(atoi(gtk_stack_get_visible_child_name(GTK_STACK(old)))));
  int tab = GPOINTER_TO_INT(g_object_get_data(G_OBJECT(host), "tab"));
  empty(host);
  g_object_set_data(G_OBJECT(host), "stack", NULL);
  JsonNode *root = engine_json(app->ea, "ballot", NULL);
  if (!root) return;
  JsonArray *sections = json_node_get_array(root);
  gboolean ribbon = app->layout == LAY_RIBBON, classic = app->layout == LAY_CLASSIC;
  GtkWidget *stack = NULL;
  if (ribbon) {
    stack = gtk_stack_new();
    GtkWidget *switcher = gtk_stack_switcher_new();
    gtk_stack_switcher_set_stack(GTK_STACK_SWITCHER(switcher), GTK_STACK(stack));
    gtk_widget_set_halign(switcher, GTK_ALIGN_START);
    gtk_box_append(GTK_BOX(host), switcher);
    gtk_box_append(GTK_BOX(host), stack);
  } else if (!classic) {
    gtk_box_append(GTK_BOX(host), label(tr(app, "ballot.top"), "title-4"));
  }
  for (guint i = 0; i < json_array_get_length(sections); i++) {
    JsonObject *sec = at(sections, i);
    GtkWidget *box = gtk_box_new(ribbon ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL, ribbon ? 16 : 6);
    if (!ribbon) gtk_box_append(GTK_BOX(box), label(str(sec, "title"), "heading"));
    JsonArray *cs = arr(sec, "controls");
    for (guint c = 0; c < json_array_get_length(cs); c++) {
      GtkWidget *w = control(app, at(cs, c), sec);
      if (!w) continue;
      if (ribbon) gtk_widget_set_valign(w, GTK_ALIGN_START);
      gtk_box_append(GTK_BOX(box), w);
    }
    if (stack) {
      char name[16];
      g_snprintf(name, sizeof name, "%u", i);
      gtk_stack_add_titled(GTK_STACK(stack), box, name, str(sec, "caption"));
    } else {
      if (classic) gtk_widget_set_size_request(box, 230, -1);
      gtk_box_append(GTK_BOX(host), box);
    }
  }
  if (stack) {
    char name[16];
    g_snprintf(name, sizeof name, "%d", CLAMP(tab, 0, (int)json_array_get_length(sections) - 1));
    gtk_stack_set_visible_child_name(GTK_STACK(stack), name);
    g_object_set_data(G_OBJECT(host), "stack", stack);
  }
  json_node_unref(root);
}

/* ── the seat bar and the hemicycle ── */
static void rounded(cairo_t *cr, double x, double y, double w, double h, double r) {
  cairo_new_sub_path(cr);
  cairo_arc(cr, x + w - r, y + r, r, -G_PI / 2, 0);
  cairo_arc(cr, x + w - r, y + h - r, r, 0, G_PI / 2);
  cairo_arc(cr, x + r, y + h - r, r, G_PI / 2, G_PI);
  cairo_arc(cr, x + r, y + r, r, G_PI, 3 * G_PI / 2);
  cairo_close_path(cr);
}
static void ink(GtkWidget *w, cairo_t *cr, double alpha) {
  GdkRGBA c;
  gtk_widget_get_color(w, &c);
  cairo_set_source_rgba(cr, c.red, c.green, c.blue, c.alpha * alpha);
}
/* text at x (its left, middle or right: at = 0, 0.5, 1), its top at y, kept within the width */
static void words(GtkWidget *w, cairo_t *cr, const char *text, double x, double y, double at, int size, int weight, int width) {
  PangoLayout *l = gtk_widget_create_pango_layout(w, text);
  PangoFontDescription *f = pango_font_description_copy(pango_context_get_font_description(gtk_widget_get_pango_context(w)));
  pango_font_description_set_absolute_size(f, size * PANGO_SCALE);
  pango_font_description_set_weight(f, weight);
  pango_layout_set_font_description(l, f);
  int tw, th;
  pango_layout_get_pixel_size(l, &tw, &th);
  cairo_move_to(cr, CLAMP(x - tw * at, 0, MAX(0, width - tw)), y);
  pango_cairo_show_layout(cr, l);
  pango_font_description_free(f);
  g_object_unref(l);
}
static void colour(cairo_t *cr, const char *hex) {
  double r, g, b;
  map_colour(hex, &r, &g, &b);
  cairo_set_source_rgb(cr, r, g, b);
}
/* data: {segments: [{color, seats, label?}], total, majority, text?} */
static void draw_bar(GtkDrawingArea *area, cairo_t *cr, int width, int height, gpointer data) {
  JsonObject *o = data;
  GtkWidget *w = GTK_WIDGET(area);
  JsonArray *seg = arr(o, "segments");
  double total = MAX(1, num(o, "total")), majority = num(o, "majority"), x = 0;
  gboolean labelled = json_object_has_member(o, "text");
  double top = labelled ? 20 : 4, h = labelled ? 30 : 22;
  if (labelled)
    for (guint i = 0; i < json_array_get_length(seg); i++) {
      double sw = num(at(seg, i), "seats") / total * width;
      ink(w, cr, 1);
      if (sw > width * 0.09) words(w, cr, str(at(seg, i), "label"), x, 0, 0, 13, 700, width);
      x += sw;
    }
  cairo_save(cr);
  rounded(cr, 0, top, width, h, h / 2);
  cairo_clip(cr);
  ink(w, cr, 0.1);
  cairo_paint(cr);
  x = 0;
  for (guint i = 0; i < json_array_get_length(seg); i++) {
    double sw = num(at(seg, i), "seats") / total * width;
    colour(cr, str(at(seg, i), "color"));
    cairo_rectangle(cr, x, top, MAX(0, sw - 2), h);
    cairo_fill(cr);
    x += sw;
  }
  cairo_restore(cr);
  double mx = majority / total * width;
  ink(w, cr, 1);
  cairo_rectangle(cr, mx - 1, top - 4, 2, h + 8);
  cairo_fill(cr);
  if (labelled) {
    ink(w, cr, 0.65);
    words(w, cr, str(o, "text"), mx, top + h + 6, 0, 13, 400, width);
  }
}
static GtkWidget *bar_of(JsonObject *segments_from, const char *segments, double total, double majority, const char *text, const char *name) {
  JsonObject *o = json_object_new();
  json_object_set_array_member(o, "segments", json_array_ref(arr(segments_from, segments)));
  json_object_set_double_member(o, "total", total);
  json_object_set_double_member(o, "majority", majority);
  if (text) json_object_set_string_member(o, "text", text);
  GtkWidget *d = gtk_drawing_area_new();
  gtk_widget_set_size_request(d, -1, text ? 76 : 30);
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(d), draw_bar, o, (GDestroyNotify)json_object_unref);
  spoken(d, name);
  return d;
}
static void draw_hemicycle(GtkDrawingArea *area, cairo_t *cr, int width, int height, gpointer data) {
  JsonObject *o = data;
  GtkWidget *w = GTK_WIDGET(area);
  JsonArray *dots = arr(o, "dots"), *colors = arr(o, "colors");
  double top = 24, R = MIN(width / 2.0 - 8, height - top - 8), cx = width / 2.0, cy = top + R, r = MAX(1, num(o, "dot") * R);
  for (guint i = 0; i < json_array_get_length(dots); i++) {
    JsonArray *d = json_array_get_array_element(dots, i);
    int k = (int)element(d, 2);
    if (k >= 0) colour(cr, json_array_get_string_element(colors, k));
    else ink(w, cr, 0.15);
    cairo_arc(cr, cx + element(d, 0) * R, cy - element(d, 1) * R, r, 0, 2 * G_PI);
    cairo_fill(cr);
  }
  double a = G_PI * (1 - num(o, "majority"));
  double dash[] = { 4, 3 };
  ink(w, cr, 0.8);
  cairo_set_dash(cr, dash, 2, 0);
  cairo_set_line_width(cr, 1.5);
  cairo_move_to(cr, cx + cos(a) * R * 0.34, cy - sin(a) * R * 0.34);
  cairo_line_to(cr, cx + cos(a) * R * 1.05, cy - sin(a) * R * 1.05);
  cairo_stroke(cr);
  ink(w, cr, 1);
  words(w, cr, str(o, "label"), cx + cos(a) * R, 2, 0.5, 12, 700, width);
  words(w, cr, str(o, "total"), cx, cy - 30, 0.5, 26, 800, width);
}
/* ── the page of results ── */
static void on_open(GtkButton *b, App *app) {
  g_free(app->open);
  app->open = g_strdup(g_object_get_data(G_OBJECT(b), "place"));
  changed(app);
}
static void on_close(GtkButton *b, App *app) {
  g_clear_pointer(&app->open, g_free);
  changed(app);
}
/* one line of a list in a card, clicking through to a place */
static GtkWidget *place_button(App *app, const char *id, GtkWidget *inside) {
  GtkWidget *b = gtk_button_new();
  gtk_button_set_child(GTK_BUTTON(b), inside);
  gtk_widget_add_css_class(b, "flat");
  gtk_widget_add_css_class(b, "line");
  g_object_set_data_full(G_OBJECT(b), "place", g_strdup(id), g_free);
  g_signal_connect(b, "clicked", G_CALLBACK(on_open), app);
  return b;
}
static GtkWidget *two_lines(const char *first, const char *second, gboolean right) {
  GtkWidget *c = column(0), *a = gtk_label_new(first), *b = gtk_label_new(second);
  gtk_label_set_xalign(GTK_LABEL(a), right);
  gtk_label_set_xalign(GTK_LABEL(b), right);
  gtk_widget_add_css_class(a, right ? "lead" : "name");
  gtk_widget_add_css_class(b, "caption");
  gtk_widget_add_css_class(b, "dim-label");
  if (!right) {
    gtk_label_set_ellipsize(GTK_LABEL(a), PANGO_ELLIPSIZE_END);
    gtk_label_set_ellipsize(GTK_LABEL(b), PANGO_ELLIPSIZE_END);
    gtk_widget_set_hexpand(c, TRUE);
  }
  gtk_box_append(GTK_BOX(c), a);
  if (*second) gtk_box_append(GTK_BOX(c), b);
  gtk_widget_set_valign(c, GTK_ALIGN_CENTER);
  return c;
}
static void fill_closest(App *app, JsonObject *s) {
  GtkWidget *c = card(2);
  gtk_box_append(GTK_BOX(c), label(str(s, "closestTitle"), "title-4"));
  JsonArray *close = arr(s, "closest");
  for (guint i = 0; i < json_array_get_length(close); i++) {
    JsonObject *x = at(close, i);
    GtkWidget *line = row();
    GtkWidget *mark = swatch(app, str(x, "color"));
    gtk_widget_set_valign(mark, GTK_ALIGN_START);
    gtk_widget_set_margin_top(mark, 5);
    gtk_box_append(GTK_BOX(line), mark);
    gtk_box_append(GTK_BOX(line), two_lines(str(x, "name"), str(x, "line"), FALSE));
    gtk_box_append(GTK_BOX(line), two_lines(str(x, "lead"), str(x, "votes"), TRUE));
    gtk_box_append(GTK_BOX(line), gtk_image_new_from_icon_name("go-next-symbolic"));
    gtk_box_append(GTK_BOX(c), place_button(app, str(x, "place"), line));
  }
  gtk_box_append(GTK_BOX(app->aside), c);
}
static gboolean fill_place(App *app) {
  JsonNode *root = engine_json(app->ea, "place", app->open);
  if (!root || !JSON_NODE_HOLDS_OBJECT(root)) {
    g_clear_pointer(&app->open, g_free);
    if (root) json_node_unref(root);
    return FALSE;
  }
  JsonObject *p = json_node_get_object(root), *r = json_node_get_object(app->results);
  JsonArray *parties = arr(r, "parties");
  GtkWidget *c = card(6), *head = row(), *back = gtk_button_new_from_icon_name("window-close-symbolic");
  GtkWidget *name = cut(str(p, "name"));
  gtk_widget_add_css_class(name, "title-4");
  gtk_widget_add_css_class(back, "flat");
  spoken(back, tr(app, "mac.close"));
  gtk_widget_set_tooltip_text(back, tr(app, "mac.close"));
  g_signal_connect(back, "clicked", G_CALLBACK(on_close), app);
  gtk_box_append(GTK_BOX(head), name);
  gtk_box_append(GTK_BOX(head), back);
  gtk_box_append(GTK_BOX(c), head);
  JsonArray *shares = arr(p, "shares"), *seats = arr(p, "seats"), *ds = arr(p, "districts");
  for (guint j = 0; j < json_array_get_length(parties); j++) {
    if (element(shares, j) <= 0.05) continue;
    GtkWidget *line = row();
    char *share = engine_format(app->ea, "pct", element(shares, j), 1), *n = engine_format(app->ea, "num", element(seats, j), 0);
    gtk_box_append(GTK_BOX(line), swatch(app, str(at(parties, j), "color")));
    gtk_box_append(GTK_BOX(line), cut(str(at(parties, j), "name")));
    gtk_box_append(GTK_BOX(line), figure(share));
    if (element(seats, j) > 0) gtk_box_append(GTK_BOX(line), figure(n));
    gtk_box_append(GTK_BOX(c), line);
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
    gtk_box_append(GTK_BOX(c), line);
    g_free(number);
    g_free(m);
    g_free(lead);
  }
  gtk_box_append(GTK_BOX(app->aside), c);
  json_node_unref(root);
  return TRUE;
}
static void on_co_chip(GtkButton *b, App *app) {
  g_free(engine_call(app->ea, "coalition", g_object_get_data(G_OBJECT(b), "json"), NULL));
  changed(app);
}
static GtkWidget *co_button(App *app, GtkWidget *b, char *json) {
  g_object_set_data_full(G_OBJECT(b), "json", json, g_free);
  g_signal_connect(b, "clicked", G_CALLBACK(on_co_chip), app);
  return b;
}
static GtkWidget *grid_cell(GtkWidget *grid, const char *text, int col, int line, const char *class) {
  GtkWidget *l = gtk_label_new(text);
  gtk_label_set_xalign(GTK_LABEL(l), col ? 1 : 0);
  if (!col) gtk_widget_set_hexpand(l, TRUE);
  if (class) gtk_widget_add_css_class(l, class);
  gtk_grid_attach(GTK_GRID(grid), l, col, line, 1, 1);
  return l;
}
static GtkWidget *table(void) {
  GtkWidget *g = gtk_grid_new();
  gtk_grid_set_column_spacing(GTK_GRID(g), 16);
  gtk_grid_set_row_spacing(GTK_GRID(g), 8);
  gtk_widget_add_css_class(g, "numeric");
  return g;
}
static void on_expanded(GtkExpander *e, GParamSpec *p, gboolean *kept_open) { *kept_open = gtk_expander_get_expanded(e); }
static GtkWidget *fold(const char *title, GtkWidget *child, gboolean *kept_open) {
  GtkWidget *e = gtk_expander_new(title), *c = card(0);
  gtk_expander_set_child(GTK_EXPANDER(e), child);
  gtk_widget_set_margin_top(child, 10);
  gtk_expander_set_expanded(GTK_EXPANDER(e), *kept_open);
  g_signal_connect(e, "notify::expanded", G_CALLBACK(on_expanded), kept_open);
  gtk_box_append(GTK_BOX(c), e);
  return c;
}

/* below the map: the tally and the chamber, who governs, coalitions, the canvass and the model's notes */
static void fill_lower(App *app, JsonObject *s) {
  GtkWidget *host = app->lower;
  empty(host);
  GtkWidget *pair = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 18);
  JsonObject *t = json_object_get_object_member(s, "tally");
  GtkWidget *tally = card(14), *g = table();
  JsonArray *head = arr(t, "head"), *rows = arr(t, "rows"), *figures = arr(t, "figures");
  for (guint i = 0; i < json_array_get_length(head); i++) grid_cell(g, json_array_get_string_element(head, i), i, 0, "dim-label");
  for (guint i = 0; i < json_array_get_length(rows); i++) {
    JsonObject *x = at(rows, i);
    GtkWidget *name = row();
    GtkWidget *face = portrait(app, x, "pic", 28);
    gtk_box_append(GTK_BOX(name), face ? face : swatch(app, str(x, "color")));
    GtkWidget *who = cut(str(x, "name"));
    gtk_label_set_width_chars(GTK_LABEL(who), 11);
    gtk_box_append(GTK_BOX(name), who);
    gtk_grid_attach(GTK_GRID(g), name, 0, i + 1, 1, 1);
    JsonArray *cells = arr(x, "cells");
    for (guint c = 0; c < json_array_get_length(cells); c++) grid_cell(g, json_array_get_string_element(cells, c), c + 1, i + 1, c == 1 ? "heading" : NULL);
  }
  GtkWidget *wide = gtk_scrolled_window_new();
  gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(wide), GTK_POLICY_AUTOMATIC, GTK_POLICY_NEVER);
  gtk_scrolled_window_set_propagate_natural_height(GTK_SCROLLED_WINDOW(wide), TRUE);
  gtk_scrolled_window_set_propagate_natural_width(GTK_SCROLLED_WINDOW(wide), TRUE);
  gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(wide), g);
  gtk_box_append(GTK_BOX(tally), wide);
  GtkWidget *figs = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 28);
  for (guint i = 0; i < json_array_get_length(figures); i++) {
    JsonObject *f = at(figures, i);
    GtkWidget *one = column(0);
    gtk_box_append(GTK_BOX(one), label(str(f, "label"), "dim-label"));
    gtk_box_append(GTK_BOX(one), label(str(f, "value"), "title-2"));
    gtk_widget_set_tooltip_text(one, str(f, "note"));
    gtk_box_append(GTK_BOX(figs), one);
  }
  gtk_box_append(GTK_BOX(tally), figs);
  gtk_box_append(GTK_BOX(pair), tally);
  JsonObject *h = json_object_get_object_member(s, "hemicycle");
  GtkWidget *chamber = card(0), *seats = gtk_drawing_area_new();
  gtk_widget_set_size_request(seats, 320, 240);
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(seats), draw_hemicycle, json_object_ref(h), (GDestroyNotify)json_object_unref);
  spoken(seats, str(h, "label"));
  gtk_widget_set_hexpand(seats, TRUE);
  gtk_box_append(GTK_BOX(chamber), seats);
  gtk_widget_set_hexpand(chamber, TRUE);
  gtk_box_append(GTK_BOX(pair), chamber);
  gtk_box_append(GTK_BOX(host), pair);

  if (!json_object_get_null_member(s, "government")) {
    JsonObject *gov = json_object_get_object_member(s, "government");
    GtkWidget *c = card(6);
    gtk_box_append(GTK_BOX(c), label(str(gov, "title"), "title-4"));
    gtk_box_append(GTK_BOX(c), label(str(gov, "text"), NULL));
    JsonArray *posts = arr(gov, "posts");
    for (guint i = 0; i < json_array_get_length(posts); i++) {
      JsonObject *x = at(posts, i);
      GtkWidget *line = row();
      gtk_box_append(GTK_BOX(line), swatch(app, str(x, "color")));
      gtk_box_append(GTK_BOX(line), label(str(x, "name"), NULL));
      gtk_box_append(GTK_BOX(line), label(str(x, "posts"), "heading"));
      gtk_box_append(GTK_BOX(c), line);
    }
    if (*str(gov, "talks")) {
      GtkWidget *b = page_link(app, str(gov, "talks"), "talks");
      gtk_widget_set_halign(b, GTK_ALIGN_START);
      gtk_box_append(GTK_BOX(c), b);
    }
    gtk_box_append(GTK_BOX(host), c);
  }
  if (!json_object_get_null_member(s, "coalition")) {
    JsonObject *co = json_object_get_object_member(s, "coalition");
    GtkWidget *c = card(8), *chips = gtk_flow_box_new();
    gtk_box_append(GTK_BOX(c), label(str(co, "title"), "title-4"));
    gtk_widget_set_tooltip_text(c, str(co, "note"));
    gtk_flow_box_set_selection_mode(GTK_FLOW_BOX(chips), GTK_SELECTION_NONE);
    gtk_flow_box_set_max_children_per_line(GTK_FLOW_BOX(chips), 20);
    gtk_widget_set_halign(chips, GTK_ALIGN_START);
    JsonArray *cs = arr(co, "chips");
    gtk_flow_box_set_min_children_per_line(GTK_FLOW_BOX(chips), MIN(json_array_get_length(cs), 6));
    for (guint i = 0; i < json_array_get_length(cs); i++) {
      JsonObject *x = at(cs, i);
      GtkWidget *b = gtk_toggle_button_new(), *line = row();
      gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(b), json_object_get_boolean_member(x, "on"));
      gtk_box_append(GTK_BOX(line), swatch(app, str(x, "color")));
      gtk_box_append(GTK_BOX(line), gtk_label_new(str(x, "short")));
      gtk_box_append(GTK_BOX(line), figure(str(x, "seats")));
      gtk_button_set_child(GTK_BUTTON(b), line);
      char *json = g_strdup_printf("{\"toggle\":\"%s\"}", str(x, "id")); /* ids are letters and digits */
      gtk_flow_box_append(GTK_FLOW_BOX(chips), co_button(app, b, json));
    }
    gtk_box_append(GTK_BOX(c), chips);
    gtk_box_append(GTK_BOX(c), bar_of(co, "bar", num(s, "total"), num(s, "majority"), NULL, str(co, "verdict")));
    gtk_box_append(GTK_BOX(c), label(str(co, "verdict"), NULL));
    if (*str(co, "spread")) gtk_box_append(GTK_BOX(c), label(str(co, "spread"), "dim-label"));
    if (*str(co, "clear")) {
      GtkWidget *b = gtk_button_new_with_label(str(co, "clear"));
      gtk_widget_set_halign(b, GTK_ALIGN_START);
      gtk_box_append(GTK_BOX(c), co_button(app, b, g_strdup("{\"pick\":[]}")));
    }
    JsonArray *suggest = arr(co, "suggest");
    if (json_array_get_length(suggest)) gtk_box_append(GTK_BOX(c), label(str(co, "suggestTitle"), "heading"));
    for (guint i = 0; i < json_array_get_length(suggest); i++) {
      JsonObject *x = at(suggest, i);
      JsonObject *pick = json_object_new();
      json_object_set_array_member(pick, "pick", json_array_ref(arr(x, "ids")));
      JsonNode *n = json_node_init_object(json_node_alloc(), pick);
      GtkWidget *b = gtk_button_new_with_label(str(x, "label"));
      gtk_widget_set_halign(b, GTK_ALIGN_START);
      gtk_widget_add_css_class(b, "flat");
      gtk_box_append(GTK_BOX(c), co_button(app, b, json_to_string(n, FALSE)));
      json_node_unref(n);
      json_object_unref(pick);
    }
    gtk_box_append(GTK_BOX(host), c);
  }

  JsonObject *canvass = json_object_get_object_member(s, "canvass");
  GtkWidget *cg = table();
  head = arr(canvass, "head"), rows = arr(canvass, "rows");
  guint cols = json_array_get_length(head);
  for (guint i = 0; i < cols; i++) grid_cell(cg, json_array_get_string_element(head, i), i, 0, "dim-label");
  /* (a world of places would be thousands of widgets: the first few hundred) */
  for (guint i = 0; app->canvass_open && i < json_array_get_length(rows) && i < 300; i++) {
    JsonObject *x = at(rows, i);
    JsonArray *cells = arr(x, "cells");
    GtkWidget *b = place_button(app, str(x, "place"), cut(json_array_get_string_element(cells, 0)));
    gtk_grid_attach(GTK_GRID(cg), b, 0, i + 1, 1, 1);
    for (guint c = 1; c < json_array_get_length(cells); c++) grid_cell(cg, json_array_get_string_element(cells, c), c, i + 1, NULL);
  }
  GtkWidget *folded = fold(str(canvass, "title"), cg, &app->canvass_open);
  g_signal_connect_swapped(gtk_widget_get_first_child(folded), "notify::expanded", G_CALLBACK(changed), app);
  gtk_box_append(GTK_BOX(host), folded);

  GtkWidget *tools = row();
  gtk_box_append(GTK_BOX(tools), page_link(app, tr(app, "ib.button"), "infobox"));
  gtk_box_append(GTK_BOX(tools), page_link(app, tr(app, "bd.button"), "borders"));
  gtk_box_append(GTK_BOX(host), tools);

  JsonObject *model = json_object_get_object_member(s, "model");
  JsonArray *ps = arr(model, "paragraphs");
  GtkWidget *notes = column(10);
  for (guint i = 0; i < json_array_get_length(ps); i++) {
    JsonObject *x = at(ps, i);
    char *text = g_strdup_printf("%s %s", str(x, "head"), str(x, "text"));
    gtk_box_append(GTK_BOX(notes), label(text, NULL));
    g_free(text);
  }
  gtk_box_append(GTK_BOX(host), fold(str(model, "title"), notes, &app->model_open));
}

static void fill_results(App *app) {
  if (!app->results || !app->screen) return;
  JsonObject *r = json_node_get_object(app->results), *s = json_node_get_object(app->screen);
  gtk_label_set_text(GTK_LABEL(app->headline), str(r, "headline"));
  gtk_label_set_text(GTK_LABEL(app->sub), str(r, "sub"));
  empty(app->winner);
  GtkWidget *won = portrait(app, r, "winner", 72);
  if (won) gtk_box_append(GTK_BOX(app->winner), won);
  gtk_widget_set_visible(app->winner, won != NULL);
  empty(app->seatbar);
  gtk_box_append(GTK_BOX(app->seatbar), bar_of(s, "bar", num(s, "total"), num(s, "majority"), str(s, "majorityText"), str(r, "headline")));
  empty(app->buttons);
  GtkWidget *sim = page_link(app, tr(app, "sim.button"), "simulate");
  gtk_box_append(GTK_BOX(app->buttons), sim);
  if (!strcmp(str(r, "chamberId"), "president")) {
    gtk_box_append(GTK_BOX(app->buttons), page_link(app, tr(app, "tk.q"), "tickets"));
    gtk_box_append(GTK_BOX(app->buttons), page_link(app, tr(app, "nb.show"), "night"));
  }
  empty(app->aside);
  if (!app->open || !fill_place(app)) fill_closest(app, s);
  fill_lower(app, s);
}

/* Neo: a tile a party across the top */
static void fill_tiles(App *app) {
  empty(app->tiles);
  if (app->layout != LAY_NEO || !app->results) return;
  JsonArray *parties = arr(json_node_get_object(app->results), "parties");
  int n = 0;
  for (guint j = 0; j < json_array_get_length(parties) && n < 8; j++) {
    JsonObject *p = at(parties, j);
    if (!json_object_get_boolean_member(p, "onBallot") || num(p, "seats") == 0) continue;
    GtkWidget *tile = card(2), *name = row();
    gtk_widget_set_hexpand(tile, TRUE);
    char *seats = engine_format(app->ea, "num", num(p, "seats"), 0), *vote = engine_format(app->ea, "pct", num(p, "vote"), 1);
    GtkWidget *face = portrait(app, p, "pic", 32);
    gtk_box_append(GTK_BOX(name), face ? face : swatch(app, str(p, "color")));
    gtk_box_append(GTK_BOX(name), cut(str(p, "short")));
    gtk_box_append(GTK_BOX(name), figure(vote));
    gtk_box_append(GTK_BOX(tile), name);
    gtk_box_append(GTK_BOX(tile), label(seats, "title-1"));
    gtk_box_append(GTK_BOX(app->tiles), tile);
    g_free(seats);
    g_free(vote);
    n++;
  }
}
/* ── the results map, as cairo draws it (world.c) ── */
static void cairo_rings(cairo_t *cr, const double *xy, const int *counts, int rings, int closed) {
  cairo_new_path(cr);
  for (int k = 0; k < rings; xy += 2 * counts[k], k++) {
    cairo_move_to(cr, xy[0], xy[1]);
    for (int i = 1; i < counts[k]; i++) cairo_line_to(cr, xy[2 * i], xy[2 * i + 1]);
    if (closed) cairo_close_path(cr);
  }
}
static void rgba(cairo_t *cr, const double *c) { cairo_set_source_rgba(cr, c[0], c[1], c[2], c[3]); }
static void finish(cairo_t *cr, const double *fill, const double *stroke, double width) {
  if (fill) {
    rgba(cr, fill);
    cairo_fill_preserve(cr);
  }
  if (stroke) {
    rgba(cr, stroke);
    cairo_set_line_width(cr, width);
    cairo_stroke_preserve(cr);
  }
  cairo_new_path(cr);
}
static void paint_path(void *cr, const double *xy, const int *counts, int rings, int closed, const double *fill, const double *stroke, double width) {
  cairo_rings(cr, xy, counts, rings, closed);
  finish(cr, fill, stroke, width);
}
static void paint_clip(void *cr, const double *xy, const int *counts, int rings) {
  cairo_save(cr);
  cairo_rings(cr, xy, counts, rings, 1);
  cairo_clip(cr);
}
static void paint_unclip(void *cr) { cairo_restore(cr); }
static void paint_circle(void *cr, double x, double y, double r, const double *fill, const double *stroke, double width) {
  cairo_new_path(cr);
  cairo_arc(cr, x, y, r, 0, 2 * G_PI);
  finish(cr, fill, stroke, width);
}
static void paint_text(void *cr, const char *text, double x, double y, int centred, const double *fill, const double *edge) {
  cairo_select_font_face(cr, "sans-serif", CAIRO_FONT_SLANT_NORMAL, CAIRO_FONT_WEIGHT_BOLD);
  cairo_set_font_size(cr, 11);
  cairo_text_extents_t t;
  cairo_text_extents(cr, text, &t);
  cairo_new_path(cr);
  cairo_move_to(cr, centred ? x - t.width / 2 : x, y + 4);
  cairo_text_path(cr, text);
  rgba(cr, edge);
  cairo_set_line_width(cr, 3);
  cairo_stroke_preserve(cr);
  rgba(cr, fill);
  cairo_fill(cr);
}
static const Painter CAIRO = { paint_path, paint_clip, paint_unclip, paint_circle, paint_text };

/* ── the map ── */
static void trace(cairo_t *cr, const Ring *r) {
  cairo_move_to(cr, r->xy[0], r->xy[1]);
  for (int i = 1; i < r->n; i++) cairo_line_to(cr, r->xy[2 * i], r->xy[2 * i + 1]);
}
static void draw_map(GtkDrawingArea *area, cairo_t *cr, int width, int height, gpointer p) {
  App *app = p;
  Map *m = app->map;
  if (!app->paint) {
    cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD);
    cairo_set_line_join(cr, CAIRO_LINE_JOIN_ROUND);
    world_draw(app->world, &CAIRO, cr, width, height, adw_style_manager_get_dark(adw_style_manager_get_default()));
    return;
  }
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
  if (!app->paint) {
    world_zoom(app->world, f < 0.1 ? 0 : f, x, y);
    gtk_widget_queue_draw(app->drawing);
    return;
  }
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
  app->fromx = x, app->fromy = y;
  if (!app->paint) {
    app->panx = app->pany = 0; /* how far this drag has gone */
    gtk_widget_grab_focus(app->drawing);
    return;
  }
  point(app, "down", x, y);
  remap(app);
}
static void on_drag_move(GtkGestureDrag *g, double dx, double dy, App *app) {
  double x, y;
  if (!app->paint) {
    if (fabs(dx) + fabs(dy) < 4 && !app->panx && !app->pany) return;
    world_drag(app->world, dx - app->panx, dy - app->pany);
    app->panx = dx, app->pany = dy;
    gtk_widget_queue_draw(app->drawing);
    return;
  }
  if (!gtk_gesture_drag_get_start_point(g, &x, &y)) return;
  point(app, "move", x + dx, y + dy);
  if (!app->redraw) app->redraw = g_timeout_add(60, repaint, app);
}
static void open_place(App *app, const char *place) {
  g_free(app->open);
  app->open = g_strdup(place);
  changed(app);
}
static void on_drag_end(GtkGestureDrag *g, double dx, double dy, App *app) {
  if (app->paint) {
    point(app, "up", 0, 0);
    changed(app);
    return;
  }
  gboolean dragged = app->panx || app->pany, add;
  double x, y;
  app->panx = app->pany = 0;
  if (dragged || !gtk_gesture_drag_get_start_point(g, &x, &y)) return;
  const char *place = world_click(app->world, x, y, &add);
  if (!place) return;
  if (!add) {
    open_place(app, place);
    return;
  }
  GdkModifierType held = gtk_event_controller_get_current_event_state(GTK_EVENT_CONTROLLER(g));
  char *json = g_strdup_printf("{\"type\":\"addLand\",\"value\":\"%s\",\"whole\":%s}", place, held & GDK_SHIFT_MASK ? "true" : "false");
  g_free(engine_call(app->ea, "act", json, NULL));
  g_free(json);
  changed(app);
}
static gboolean on_map_key(GtkEventControllerKey *c, guint key, guint code, GdkModifierType mods, App *app) {
  Tools *t = world_tools(app->world);
  if (app->paint || !t->selecting || mods & (GDK_CONTROL_MASK | GDK_ALT_MASK)) return FALSE;
  if (key == GDK_KEY_Left) world_step(app->world, -1, 0);
  else if (key == GDK_KEY_Right) world_step(app->world, 1, 0);
  else if (key == GDK_KEY_Up) world_step(app->world, 0, -1);
  else if (key == GDK_KEY_Down) world_step(app->world, 0, 1);
  else if (key == GDK_KEY_Return || key == GDK_KEY_space) {
    if (world_cursor(app->world)) open_place(app, world_cursor(app->world));
  } else if (key == GDK_KEY_Escape) {
    t->selecting = FALSE;
    changed(app);
  } else return FALSE;
  gtk_widget_queue_draw(app->drawing);
  return TRUE;
}
static void on_pan_begin(GtkGestureDrag *g, double x, double y, App *app) { app->fromx = app->panx, app->fromy = app->pany; }
static void on_pan(GtkGestureDrag *g, double dx, double dy, App *app) {
  if (!app->paint) return;
  app->panx = app->fromx + dx, app->pany = app->fromy + dy;
  gtk_widget_queue_draw(app->drawing);
}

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
/* a candidate's picture: cut square from the middle, 256 across, on white, as a JPEG data: address */
typedef struct { App *app; JsonObject *item; } ImageAsk;
static void on_image_chosen(GObject *d, GAsyncResult *r, gpointer p) {
  ImageAsk *ask = p;
  GFile *file = gtk_file_dialog_open_finish(GTK_FILE_DIALOG(d), r, NULL);
  char *path = file ? g_file_get_path(file) : NULL;
  GdkPixbuf *whole = path ? gdk_pixbuf_new_from_file(path, NULL) : NULL;
  if (whole) {
    GdkPixbuf *turned = gdk_pixbuf_apply_embedded_orientation(whole);
    int w = gdk_pixbuf_get_width(turned), h = gdk_pixbuf_get_height(turned), side = MIN(w, h);
    GdkPixbuf *cut = gdk_pixbuf_new_subpixbuf(turned, (w - side) / 2, (h - side) / 2, side, side);
    GdkPixbuf *square = gdk_pixbuf_composite_color_simple(cut, 256, 256, GDK_INTERP_BILINEAR, 255, 16, 0xffffff, 0xffffff);
    char *bytes = NULL;
    gsize n = 0;
    if (square && gdk_pixbuf_save_to_buffer(square, &bytes, &n, "jpeg", NULL, "quality", "85", NULL)) {
      char *text = g_base64_encode((const guchar *)bytes, n), *address = g_strconcat("data:image/jpeg;base64,", text, NULL);
      page_send(ask->app, ask->item, json_node_init_string(json_node_alloc(), address));
      g_free(address);
      g_free(text);
    }
    g_free(bytes);
    g_clear_object(&square);
    g_object_unref(cut);
    g_object_unref(turned);
    g_object_unref(whole);
  }
  g_free(path);
  g_clear_object(&file);
  json_object_unref(ask->item);
  g_free(ask);
}
static void on_image_button(GtkButton *b, App *app) {
  ImageAsk *ask = g_new0(ImageAsk, 1);
  ask->app = app;
  ask->item = json_object_ref(item_of(GTK_WIDGET(b)));
  GtkFileDialog *d = gtk_file_dialog_new();
  GtkFileFilter *images = gtk_file_filter_new();
  gtk_file_filter_add_pixbuf_formats(images);
  gtk_file_dialog_set_default_filter(d, images);
  g_object_unref(images);
  GtkRoot *root = gtk_widget_get_root(GTK_WIDGET(b));
  gtk_file_dialog_open(d, GTK_IS_WINDOW(root) ? GTK_WINDOW(root) : NULL, NULL, on_image_chosen, ask);
  g_object_unref(d);
}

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
  if (!strcmp(kind, "image")) {
    GtkWidget *b = gtk_button_new_with_label(text);
    gtk_widget_set_halign(b, GTK_ALIGN_START);
    keep_item(b, item);
    g_signal_connect(b, "clicked", G_CALLBACK(on_image_button), app);
    return b;
  }
  if (!strcmp(kind, "picture")) {
    GtkWidget *w = portrait(app, item, "pic", 96);
    if (!w) return gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_accessible_update_property(GTK_ACCESSIBLE(w), GTK_ACCESSIBLE_PROPERTY_LABEL, text, -1);
    return w;
  }
  if (!strcmp(kind, "row")) {
    GtkWidget *line = row(), *face = portrait(app, item, "pic", 28);
    if (face) gtk_box_append(GTK_BOX(line), face);
    else if (*str(item, "color")) gtk_box_append(GTK_BOX(line), swatch(app, str(item, "color")));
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

/* ── the screens: a dialog, or the sidebar's place when they work on the map ── */
static gboolean beside(const char *page) {
  return page && (g_str_has_prefix(page, "borders") || g_str_has_prefix(page, "night") || g_str_has_prefix(page, "simulate"));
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
  gboolean panelled = app->page && strcmp(app->page, "settings");
  char *text = engine_call(app->ea, "page", panelled ? app->page : "", NULL);
  JsonNode *root = *text ? json_from_string(text, NULL) : NULL;
  g_free(text);
  app->paint = FALSE;
  if (panelled && root && JSON_NODE_HOLDS_OBJECT(root)) {
    JsonObject *o = json_node_get_object(root);
    gtk_label_set_text(GTK_LABEL(app->panel_title), str(o, "title"));
    g_free(app->back);
    app->back = g_strdup(str(o, "back"));
    gtk_button_set_label(GTK_BUTTON(app->panel_back), tr(app, *app->back ? "menu.back" : "ib.close"));
    /* a dialog has its own close button */
    gtk_widget_set_visible(app->panel_back, *app->back || beside(app->page));
    if (app->dialog) adw_dialog_set_title(app->dialog, str(o, "title"));
    app->paint = json_object_has_member(o, "paint");
    set_tick(app, json_object_has_member(o, "tick") ? (guint)num(o, "tick") : 0);
    sync_items(app, arr(o, "items"));
  } else {
    set_tick(app, 0);
  }
  if (root) json_node_unref(root);
}
static void on_dialog_closed(AdwDialog *d, App *app) {
  if (app->dialog != d) return;
  app->dialog = NULL;
  open_page(app, NULL);
}
static void close_dialog(App *app) {
  AdwDialog *d = app->dialog;
  if (!d) return;
  app->dialog = NULL;
  adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(adw_dialog_get_child(d)), NULL);
  adw_dialog_force_close(d);
}
/* puts the panel where the open page belongs */
static void house_panel(App *app) {
  gboolean dialog = app->page && strcmp(app->page, "settings") && !beside(app->page);
  GtkWidget *parent = gtk_widget_get_parent(app->panel);
  if (dialog && !app->dialog) {
    if (parent) gtk_box_remove(GTK_BOX(parent), app->panel);
    GtkWidget *view = adw_toolbar_view_new();
    adw_toolbar_view_add_top_bar(ADW_TOOLBAR_VIEW(view), adw_header_bar_new());
    adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(view), app->panel);
    app->dialog = adw_dialog_new();
    adw_dialog_set_child(app->dialog, view);
    adw_dialog_set_content_width(app->dialog, 520);
    adw_dialog_set_content_height(app->dialog, 620);
    g_signal_connect(app->dialog, "closed", G_CALLBACK(on_dialog_closed), app);
    adw_dialog_present(app->dialog, GTK_WIDGET(app->window));
  } else if (!dialog) {
    close_dialog(app);
  }
  gtk_widget_set_visible(app->panel_title, !dialog);
}
static void open_page(App *app, const char *id) {
  char *now = id && *id ? g_strdup(id) : NULL;
  g_free(app->page);
  app->page = now;
  clear_items(app);
  app->zoom = 1, app->panx = app->pany = 0;
  world_tools(app->world)->selecting = world_tools(app->world)->adding = FALSE;
  set_tick(app, 0);
  if (now && !strcmp(now, "settings")) show_view(app, "prefs");
  /* Weekly Elections opened from its card is a window over the start screen, not over the editor */
  else if (now && !(!strcmp(now, "weekly") && !strcmp(adw_view_stack_get_visible_child_name(ADW_VIEW_STACK(app->stack)), "start"))) show_view(app, "editor");
  house_panel(app);
  arrange(app);
  changed(app);
}
static void on_back(GtkButton *b, App *app) { open_page(app, app->back); }

/* Command: what's been typed and answered, over the prompt */
static void fill_log(App *app) {
  if (app->layout != LAY_COMMAND || app->page) return;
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

/* ── the menu, and what it does ── */
static void act_again(App *app) { engine_act(app->ea, "resimulate", NULL); changed(app); }
static void act_undo(App *app) { engine_act(app->ea, "undo", NULL); changed(app); }
static void act_reset(App *app) { engine_act(app->ea, "reset", NULL); changed(app); }
static void act_save(App *app);
static void act_open(App *app);
static void act_copy(App *app) {
  char *code = engine_call(app->ea, "shareCode", NULL);
  gdk_clipboard_set_text(gtk_widget_get_clipboard(GTK_WIDGET(app->window)), code);
  g_free(code);
}
static void complain(App *app, const char *what) {
  AdwDialog *d = adw_alert_dialog_new(what, NULL);
  adw_alert_dialog_add_response(ADW_ALERT_DIALOG(d), "close", tr(app, "ib.close"));
  adw_dialog_present(d, GTK_WIDGET(app->window));
}
static void pasted(GObject *clip, GAsyncResult *res, gpointer p) {
  App *app = p;
  char *code = gdk_clipboard_read_text_finish(GDK_CLIPBOARD(clip), res, NULL);
  if (!code) return;
  char *ok = engine_call(app->ea, "loadCode", code, NULL);
  if (strcmp(ok, "true")) complain(app, tr(app, "mac.badCode"));
  else show_view(app, "editor");
  changed(app);
  g_free(ok);
  g_free(code);
}
static void act_paste(App *app) { gdk_clipboard_read_text_async(gtk_widget_get_clipboard(GTK_WIDGET(app->window)), NULL, pasted, app); }
static void on_menu_pick(GtkButton *b, App *app) {
  gtk_menu_button_popdown(GTK_MENU_BUTTON(app->menu));
  const char *page = g_object_get_data(G_OBJECT(b), "page");
  void (*what)(App *) = (void (*)(App *))g_object_get_data(G_OBJECT(b), "what");
  if (what) what(app);
  else open_page(app, page);
}
static GtkWidget *menu_entry(App *app, GtkWidget *box, const char *text, const char *page, void (*what)(App *)) {
  GtkWidget *b = gtk_button_new(), *l = gtk_label_new(text);
  gtk_label_set_xalign(GTK_LABEL(l), 0);
  gtk_button_set_child(GTK_BUTTON(b), l);
  gtk_widget_add_css_class(b, "flat");
  g_object_set_data_full(G_OBJECT(b), "page", g_strdup(page), g_free);
  g_object_set_data(G_OBJECT(b), "what", (gpointer)what);
  g_signal_connect(b, "clicked", G_CALLBACK(on_menu_pick), app);
  gtk_box_append(GTK_BOX(box), b);
  return b;
}
static void to_start(App *app) {
  open_page(app, NULL);
  show_view(app, "start");
}
/* the screens there are now (tickets and the night need the presidency), and the rest of the commands */
static void fill_menu(App *app) {
  if (!app->menu) return;
  GtkWidget *box = column(2);
  const char *view = adw_view_stack_get_visible_child_name(ADW_VIEW_STACK(app->stack));
  app->undo = NULL;
  if (!strcmp(view, "editor")) {
    JsonNode *root = engine_json(app->ea, "menu", NULL);
    JsonArray *entries = root && JSON_NODE_HOLDS_ARRAY(root) ? json_node_get_array(root) : NULL;
    for (guint i = 0; entries && i < json_array_get_length(entries); i++)
      if (strcmp(str(at(entries, i), "id"), "settings")) menu_entry(app, box, str(at(entries, i), "label"), str(at(entries, i), "id"), NULL);
    if (root) json_node_unref(root);
    gtk_box_append(GTK_BOX(box), gtk_separator_new(GTK_ORIENTATION_HORIZONTAL));
    menu_entry(app, box, tr(app, "menu.choose"), "", to_start);
    app->undo = menu_entry(app, box, tr(app, "foot.undo"), "", act_undo);
    menu_entry(app, box, tr(app, "tty.reset"), "", act_reset);
    menu_entry(app, box, tr(app, "file.save"), "", act_save);
    menu_entry(app, box, tr(app, "mac.copyCode"), "", act_copy);
  } else {
    menu_entry(app, box, tr(app, "prefs.title"), "settings", NULL);
  }
  menu_entry(app, box, tr(app, "file.open"), "", act_open);
  menu_entry(app, box, tr(app, "mac.pasteCode"), "", act_paste);
  if (app->undo) {
    JsonNode *state = engine_json(app->ea, "state", NULL);
    if (state) {
      gtk_widget_set_sensitive(app->undo, json_object_get_boolean_member(json_node_get_object(state), "canUndo"));
      json_node_unref(state);
    }
  }
  GtkWidget *pop = gtk_popover_new();
  gtk_popover_set_child(GTK_POPOVER(pop), box);
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(app->menu), pop);
}

/* ── the header bar ── */
static GtkWidget *tool(App *app, const char *icon, const char *text, GtkWidget *b) {
  AdwButtonContent *c = ADW_BUTTON_CONTENT(adw_button_content_new());
  adw_button_content_set_icon_name(c, icon);
  adw_button_content_set_label(c, text);
  gtk_button_set_child(GTK_BUTTON(b), GTK_WIDGET(c));
  gtk_widget_add_css_class(b, "flat");
  adw_header_bar_pack_start(app->bar, b);
  return app->headed[app->nheaded++] = b;
}
static void on_hide(GtkToggleButton *b, App *app) {
  app->hidden = gtk_toggle_button_get_active(b);
  adw_button_content_set_label(ADW_BUTTON_CONTENT(gtk_button_get_child(GTK_BUTTON(b))), tr(app, app->hidden ? "view.show" : "view.hide"));
  arrange(app);
}
static void on_again(GtkButton *b, App *app) { act_again(app); }
static void on_setup(GtkButton *b, App *app) { open_page(app, "setup:0"); }
static void on_prefs(GtkButton *b, App *app) { open_page(app, "settings"); }
static void on_prefs_back(GtkButton *b, App *app) {
  open_page(app, NULL);
  show_view(app, g_object_get_data(G_OBJECT(app->stack), "from"));
}
static void fill_header(App *app) {
  for (int i = 0; i < app->nheaded; i++) adw_header_bar_remove(app->bar, app->headed[i]);
  app->nheaded = 0;
  app->menu = app->hide = NULL;
  const char *view = adw_view_stack_get_visible_child_name(ADW_VIEW_STACK(app->stack));
  if (!strcmp(view, "editor")) {
    app->hide = gtk_toggle_button_new();
    gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(app->hide), app->hidden);
    tool(app, "sidebar-show-symbolic", tr(app, app->hidden ? "view.show" : "view.hide"), app->hide);
    g_signal_connect(app->hide, "toggled", G_CALLBACK(on_hide), app);
    g_signal_connect(tool(app, "view-refresh-symbolic", tr(app, "mac.resimulate"), gtk_button_new()), "clicked", G_CALLBACK(on_again), app);
    g_signal_connect(tool(app, "emblem-system-symbolic", tr(app, "wiz.open"), gtk_button_new()), "clicked", G_CALLBACK(on_setup), app);
    g_signal_connect(tool(app, "preferences-other-symbolic", tr(app, "prefs.title"), gtk_button_new()), "clicked", G_CALLBACK(on_prefs), app);
  }
  if (!strcmp(view, "prefs")) {
    g_signal_connect(tool(app, "go-previous-symbolic", tr(app, "menu.back"), gtk_button_new()), "clicked", G_CALLBACK(on_prefs_back), app);
  } else {
    app->menu = gtk_menu_button_new();
    gtk_menu_button_set_icon_name(GTK_MENU_BUTTON(app->menu), "open-menu-symbolic");
    gtk_menu_button_set_primary(GTK_MENU_BUTTON(app->menu), TRUE);
    spoken(app->menu, tr(app, "menu.title"));
    adw_header_bar_pack_end(app->bar, app->menu);
    app->headed[app->nheaded++] = app->menu;
  }
  GtkWidget *title = row();
  if (!strcmp(view, "prefs")) gtk_box_append(GTK_BOX(title), label(tr(app, "prefs.title"), "heading"));
  else {
    if (gtk_icon_theme_has_icon(gtk_icon_theme_get_for_display(gdk_display_get_default()), "electoral-abomination"))
      gtk_box_append(GTK_BOX(title), gtk_image_new_from_icon_name("electoral-abomination"));
    gtk_box_append(GTK_BOX(title), label("elabs", "heading"));
  }
  adw_header_bar_set_title_widget(app->bar, title);
  fill_menu(app);
}
static void show_view(App *app, const char *name) {
  const char *now = adw_view_stack_get_visible_child_name(ADW_VIEW_STACK(app->stack));
  if (!strcmp(now, name)) return;
  if (strcmp(now, "prefs")) g_object_set_data_full(G_OBJECT(app->stack), "from", g_strdup(now), g_free);
  adw_view_stack_set_visible_child_name(ADW_VIEW_STACK(app->stack), name);
  fill_header(app);
}

/* ── Preferences: a page of its own, from the engine's controls ── */
static void on_pref(AdwComboRow *r, GParamSpec *p, App *app) {
  char **values = g_object_get_data(G_OBJECT(r), "values");
  guint i = adw_combo_row_get_selected(r);
  if (i == GTK_INVALID_LIST_POSITION) return;
  JsonNode *out = engine_page_act(app->ea, item_of(GTK_WIDGET(r)), json_node_init_string(json_node_alloc(), values[i]));
  if (out) json_node_unref(out);
  changed(app);
}
/* ── the intro film, over the whole window ── */
static void end_intro(App *app) {
  if (!app->intro) return;
  if (app->frames) g_source_remove(app->frames);
  app->frames = 0;
  gtk_overlay_remove_overlay(GTK_OVERLAY(app->over), app->cover);
  app->cover = NULL;
  intro_free(app->intro);
  app->intro = NULL;
  engine_intro_seen(app->ea);
}
static void draw_intro(GtkDrawingArea *area, cairo_t *cr, int w, int h, gpointer p) {
  App *app = p;
  cairo_set_source_rgb(cr, 0x0d / 255.0, 0, 0x1f / 255.0);
  cairo_paint(cr);
  cairo_surface_t *pic = app->intro ? intro_picture(app->intro) : NULL;
  if (!pic) return;
  double k = MIN(w / (double)INTRO_W, h / (double)INTRO_H);
  cairo_translate(cr, (w - INTRO_W * k) / 2, (h - INTRO_H * k) / 2);
  cairo_scale(cr, k, k);
  cairo_set_source_surface(cr, pic, 0, 0);
  cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR);
  cairo_paint(cr);
}
static gboolean intro_tick(gpointer p) {
  App *app = p;
  if (intro_step(app->intro)) gtk_widget_queue_draw(app->screen_area);
  if (!intro_over(app->intro)) return G_SOURCE_CONTINUE;
  app->frames = 0;
  end_intro(app);
  return G_SOURCE_REMOVE;
}
static void on_skip(GtkButton *b, App *app) { end_intro(app); }
static void on_sound(GtkButton *b, App *app) {
  intro_mute(app->intro, !intro_muted(app->intro));
  gtk_button_set_icon_name(b, intro_muted(app->intro) ? "audio-volume-muted-symbolic" : "audio-volume-high-symbolic");
}
static void on_play(GtkButton *b, App *app) {
  intro_play(app->intro);
  gtk_widget_set_visible(app->play_button, FALSE);
  gtk_widget_set_visible(app->sound_button, TRUE);
}
static gboolean on_intro_key(GtkEventControllerKey *k, guint key, guint code, GdkModifierType mods, App *app) {
  if (!app->intro) return FALSE;
  if (key == GDK_KEY_Escape) { end_intro(app); return TRUE; }
  /* Tab, Enter and Space work the film's own buttons; nothing behind it hears the keyboard */
  return !(key == GDK_KEY_Tab || key == GDK_KEY_ISO_Left_Tab || key == GDK_KEY_Return || key == GDK_KEY_space);
}
/* kind: 1 a first start (and Preferences), 2 the first since an update */
static void start_intro(App *app, int kind, gboolean asked) {
  if (app->intro || !kind) return;
  gboolean motion = TRUE;
  g_object_get(gtk_settings_get_default(), "gtk-enable-animations", &motion, NULL);
  char *info = engine_call(app->ea, "intro", NULL);
  app->intro = intro_new(app->data, info, kind == 2, !motion && !asked);
  g_free(info);
  if (!app->intro) return;
  engine_intro_seen(app->ea); /* shown: quitting halfway must not bring it back */
  app->cover = gtk_overlay_new();
  app->screen_area = gtk_drawing_area_new();
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(app->screen_area), draw_intro, app, NULL);
  gtk_overlay_set_child(GTK_OVERLAY(app->cover), app->screen_area);
  GtkWidget *keys = row();
  gtk_widget_set_halign(keys, GTK_ALIGN_END);
  gtk_widget_set_valign(keys, GTK_ALIGN_END);
  gtk_widget_set_margin_end(keys, 16);
  gtk_widget_set_margin_bottom(keys, 16);
  app->play_button = gtk_button_new_with_label(intro_word(app->intro, "play"));
  app->sound_button = gtk_button_new_from_icon_name("audio-volume-high-symbolic");
  gtk_widget_set_tooltip_text(app->sound_button, intro_word(app->intro, "sound"));
  spoken(app->sound_button, intro_word(app->intro, "sound"));
  GtkWidget *skip = gtk_button_new_with_label(intro_word(app->intro, "skip"));
  g_signal_connect(app->play_button, "clicked", G_CALLBACK(on_play), app);
  g_signal_connect(app->sound_button, "clicked", G_CALLBACK(on_sound), app);
  g_signal_connect(skip, "clicked", G_CALLBACK(on_skip), app);
  GtkWidget *all[] = { app->play_button, app->sound_button, skip };
  for (int i = 0; i < 3; i++) { gtk_widget_add_css_class(all[i], "osd"); gtk_box_append(GTK_BOX(keys), all[i]); }
  gtk_widget_set_visible(app->play_button, intro_held(app->intro));
  gtk_widget_set_visible(app->sound_button, !intro_held(app->intro));
  gtk_overlay_add_overlay(GTK_OVERLAY(app->cover), keys);
  gtk_overlay_add_overlay(GTK_OVERLAY(app->over), app->cover);
  gtk_widget_grab_focus(skip);
  app->frames = g_timeout_add(8, intro_tick, app);
}
static void on_watch(GtkButton *b, App *app) { start_intro(app, 1, TRUE); }

/* ── a newer release ── asked for on a thread a few seconds after start; nothing shows unless there is one */
typedef struct { App *app; char *json, *url, *page, *downloading, *installing, *failed, *open; gsize size; AdwMessageDialog *dialog; guint tick; gboolean ok; } Update;
static void update_free(Update *u) {
  g_free(u->json); g_free(u->url); g_free(u->page); g_free(u->downloading); g_free(u->installing); g_free(u->failed); g_free(u->open); g_free(u);
}
static gboolean update_tick(gpointer p) {
  Update *u = p;
  const int pct = update_percent();
  char n[8];
  g_snprintf(n, sizeof n, "%d%%", pct);
  GString *s = g_string_new(u->downloading);
  g_string_replace(s, "{pct}", n, 0);
  adw_message_dialog_set_body(u->dialog, pct >= 100 ? u->installing : s->str);
  g_string_free(s, TRUE);
  return G_SOURCE_CONTINUE;
}
static void on_update_answer(AdwMessageDialog *d, const char *answer, Update *u) {
  if (!strcmp(answer, "open")) gtk_show_uri(u->app->window, u->page, GDK_CURRENT_TIME);
  update_free(u);
}
static gboolean update_done(gpointer p) {
  Update *u = p;
  g_source_remove(u->tick);
  if (u->ok) {
    gtk_window_destroy(GTK_WINDOW(u->dialog));
    g_application_quit(g_application_get_default());
    update_free(u);
  } else {
    adw_message_dialog_set_body(u->dialog, u->failed);
    adw_message_dialog_set_response_label(u->dialog, "go", u->open);
    adw_message_dialog_set_response_enabled(u->dialog, "later", TRUE);
    adw_message_dialog_set_response_enabled(u->dialog, "go", TRUE);
    g_signal_handlers_disconnect_matched(u->dialog, G_SIGNAL_MATCH_DATA, 0, 0, NULL, NULL, u);
    adw_message_dialog_add_response(u->dialog, "open", u->open);
    adw_message_dialog_remove_response(u->dialog, "go");
    g_signal_connect(u->dialog, "response", G_CALLBACK(on_update_answer), u);
    gtk_window_present(GTK_WINDOW(u->dialog));
  }
  return G_SOURCE_REMOVE;
}
static gpointer update_fetch_thread(gpointer p) {
  Update *u = p;
  u->ok = update_install(u->url, u->size);
  g_idle_add(update_done, u);
  return NULL;
}
static void on_update_choice(AdwMessageDialog *d, const char *answer, Update *u) {
  if (strcmp(answer, "go")) { update_free(u); return; }
  /* the window stays, showing how far it has got, until the download is in place */
  adw_message_dialog_set_response_enabled(d, "go", FALSE);
  adw_message_dialog_set_response_enabled(d, "later", FALSE);
  gtk_window_present(GTK_WINDOW(d));
  u->tick = g_timeout_add(200, update_tick, u);
  g_thread_unref(g_thread_new("update", update_fetch_thread, u));
}
static gboolean update_offer(gpointer p) {
  Update *u = p;
  App *app = u->app;
  if (app->intro) return G_SOURCE_CONTINUE; /* after the film */
  char *out = u->json ? engine_call(app->ea, "update", u->json, "linux-native", NULL) : NULL;
  JsonNode *node = out ? json_from_string(out, NULL) : NULL;
  g_free(out);
  if (!node || !JSON_NODE_HOLDS_OBJECT(node)) {
    g_clear_pointer(&node, json_node_unref);
    update_free(u);
    return G_SOURCE_REMOVE;
  }
  JsonObject *o = json_node_get_object(node);
#define WORD(k) g_strdup(json_object_get_string_member(o, k))
  u->url = WORD("url"); u->page = WORD("page"); u->downloading = WORD("downloading"); u->installing = WORD("installing"); u->failed = WORD("failed"); u->open = WORD("open");
#undef WORD
  u->size = (gsize)json_object_get_int_member(o, "size");
  u->dialog = ADW_MESSAGE_DIALOG(adw_message_dialog_new(app->window, json_object_get_string_member(o, "title"), json_object_get_string_member(o, "body")));
  adw_message_dialog_add_responses(u->dialog, "later", json_object_get_string_member(o, "later"), "go", json_object_get_string_member(o, "go"), NULL);
  adw_message_dialog_set_response_appearance(u->dialog, "go", ADW_RESPONSE_SUGGESTED);
  adw_message_dialog_set_default_response(u->dialog, "go");
  adw_message_dialog_set_close_response(u->dialog, "later");
  /* "Update" keeps the window up (it shows the download); the other answers close it */
  gtk_window_set_hide_on_close(GTK_WINDOW(u->dialog), TRUE);
  g_signal_connect(u->dialog, "response", G_CALLBACK(on_update_choice), u);
  gtk_window_present(GTK_WINDOW(u->dialog));
  json_node_unref(node);
  return G_SOURCE_REMOVE;
}
static gpointer update_look_thread(gpointer p) {
  Update *u = p;
  g_usleep(2 * G_USEC_PER_SEC);
  u->json = update_latest();
  g_timeout_add(500, update_offer, u);
  return NULL;
}
static void look_for_update(App *app) {
  if (!update_target()) return;
  Update *u = g_new0(Update, 1);
  u->app = app;
  g_thread_unref(g_thread_new("update-look", update_look_thread, u));
}

static void fill_prefs(App *app) {
  GtkWidget *page = adw_preferences_page_new();
  AdwPreferencesGroup *group = ADW_PREFERENCES_GROUP(adw_preferences_group_new());
  JsonNode *root = engine_json(app->ea, "page", "settings");
  JsonArray *items = root && JSON_NODE_HOLDS_OBJECT(root) ? arr(json_node_get_object(root), "items") : NULL;
  for (guint i = 0; items && i < json_array_get_length(items); i++) {
    JsonObject *item = at(items, i);
    if (strcmp(str(item, "kind"), "menu")) continue;
    JsonArray *options = arr(item, "options");
    guint n = json_array_get_length(options), now = 0;
    char **labels = g_new0(char *, n + 1), **values = g_new0(char *, n + 1);
    for (guint j = 0; j < n; j++) {
      labels[j] = g_strdup(str(at(options, j), "label"));
      values[j] = g_strdup(str(at(options, j), "value"));
      if (!strcmp(values[j], str(item, "value"))) now = j;
    }
    GtkWidget *combo = adw_combo_row_new();
    adw_preferences_row_set_title(ADW_PREFERENCES_ROW(combo), str(item, "label"));
    GtkStringList *model = gtk_string_list_new((const char *const *)labels);
    adw_combo_row_set_model(ADW_COMBO_ROW(combo), G_LIST_MODEL(model));
    g_object_unref(model);
    g_strfreev(labels);
    adw_combo_row_set_selected(ADW_COMBO_ROW(combo), now);
    keep_item(combo, item);
    g_object_set_data_full(G_OBJECT(combo), "values", values, (GDestroyNotify)g_strfreev);
    g_signal_connect(combo, "notify::selected", G_CALLBACK(on_pref), app);
    adw_preferences_group_add(group, combo);
  }
  if (root) json_node_unref(root);
  adw_preferences_page_add(ADW_PREFERENCES_PAGE(page), group);
  AdwPreferencesGroup *film = ADW_PREFERENCES_GROUP(adw_preferences_group_new());
  JsonNode *info = engine_json(app->ea, "intro", NULL);
  if (info && JSON_NODE_HOLDS_OBJECT(info)) {
    GtkWidget *watch = adw_action_row_new();
    adw_preferences_row_set_title(ADW_PREFERENCES_ROW(watch), str(json_node_get_object(info), "watch"));
    adw_action_row_add_suffix(ADW_ACTION_ROW(watch), gtk_image_new_from_icon_name("media-playback-start-symbolic"));
    gtk_list_box_row_set_activatable(GTK_LIST_BOX_ROW(watch), TRUE);
    g_signal_connect(watch, "activated", G_CALLBACK(on_watch), app);
    adw_preferences_group_add(film, watch);
  }
  if (info) json_node_unref(info);
  adw_preferences_page_add(ADW_PREFERENCES_PAGE(page), film);
  adw_bin_set_child(ADW_BIN(app->prefs_page), page);
}

/* ── the start screen: one map at a time ── */
static JsonNode *engine_json_picture(App *app, const char *choice) {
  char *text = engine_call(app->ea, "startPicture", choice, "520", "290", NULL);
  JsonNode *n = *text ? json_from_string(text, NULL) : NULL;
  g_free(text);
  return n;
}

static JsonArray *choices(App *app, JsonNode **keep) {
  *keep = engine_json(app->ea, "startChoices", NULL);
  return *keep ? json_node_get_array(*keep) : NULL;
}
static void draw_choice(GtkDrawingArea *area, cairo_t *cr, int width, int height, gpointer data) {
  JsonObject *o = data;
  gboolean dark = adw_style_manager_get_dark(adw_style_manager_get_default());
  cairo_set_source_rgb(cr, dark ? 0.16 : 0.91, dark ? 0.17 : 0.94, dark ? 0.2 : 0.97);
  cairo_paint(cr);
  const char *which[2] = { "rest", "places" };
  for (int k = 0; k < 2; k++) {
    JsonArray *rings = arr(o, which[k]);
    for (guint i = 0; i < json_array_get_length(rings); i++) {
      JsonArray *p = json_array_get_array_element(rings, i);
      guint n = json_array_get_length(p);
      cairo_move_to(cr, element(p, 0), element(p, 1));
      for (guint j = 2; j + 1 < n; j += 2) cairo_line_to(cr, element(p, j), element(p, j + 1));
      cairo_close_path(cr);
      if (k && json_object_has_member(o, "colors")) { /* each state its own (Weekly Elections' card) */
        double r, g, b;
        map_colour(json_array_get_string_element(arr(o, "colors"), i), &r, &g, &b);
        cairo_set_source_rgb(cr, r, g, b);
        cairo_fill(cr);
      }
    }
    if (k) cairo_set_source_rgb(cr, 0.21, 0.52, 0.89);
    else cairo_set_source_rgb(cr, dark ? 0.26 : 0.94, dark ? 0.27 : 0.94, dark ? 0.29 : 0.93);
    cairo_fill(cr);
  }
}
static void fill_start(App *app);
static void pick_choice(App *app, int to) {
  JsonNode *keep;
  JsonArray *all = choices(app, &keep);
  int n = all ? (int)json_array_get_length(all) : 1;
  app->choice = (guint)((to % n + n) % n);
  json_node_unref(keep);
  fill_start(app);
}
static void on_prev(GtkButton *b, App *app) { pick_choice(app, (int)app->choice - 1); }
static void on_next(GtkButton *b, App *app) { pick_choice(app, (int)app->choice + 1); }
static void on_dot(GtkButton *b, App *app) { pick_choice(app, GPOINTER_TO_INT(g_object_get_data(G_OBJECT(b), "at"))); }
static void on_go(GtkButton *b, App *app) {
  const char *map = g_object_get_data(G_OBJECT(b), "map");
  if (!strcmp(map, "weekly")) {
    open_page(app, "weekly");
    return;
  }
  engine_act(app->ea, "map", map);
  g_clear_pointer(&app->open, g_free);
  show_view(app, "editor");
  changed(app);
}
static void open_scenario(App *app, GFile *f) {
  char *path = g_file_get_path(f);
  const char *why = path ? engine_open_file(app->ea, path) : "file.broken";
  g_free(path);
  if (why) complain(app, tr(app, why));
  else {
    g_clear_pointer(&app->open, g_free);
    show_view(app, "editor");
    changed(app);
  }
}
static void opened(GObject *dialog, GAsyncResult *res, gpointer p) {
  GFile *f = gtk_file_dialog_open_finish(GTK_FILE_DIALOG(dialog), res, NULL);
  if (!f) return;
  open_scenario(p, f);
  g_object_unref(f);
}
static void saved(GObject *dialog, GAsyncResult *res, gpointer p) {
  App *app = p;
  GFile *f = gtk_file_dialog_save_finish(GTK_FILE_DIALOG(dialog), res, NULL);
  if (!f) return;
  char *path = g_file_get_path(f);
  if (!path || !engine_save_file(app->ea, path)) complain(app, tr(app, "file.saveFail"));
  g_free(path);
  g_object_unref(f);
}
static void act_save(App *app) {
  GtkFileDialog *d = gtk_file_dialog_new();
  char *name = engine_file_name();
  gtk_file_dialog_set_initial_name(d, name);
  g_free(name);
  gtk_file_dialog_save(d, app->window, NULL, saved, app);
  g_object_unref(d);
}
static void on_import(GtkButton *b, App *app) {
  GtkFileDialog *d = gtk_file_dialog_new();
  gtk_file_dialog_open(d, app->window, NULL, opened, app);
  g_object_unref(d);
}
static void act_open(App *app) { on_import(NULL, app); }
/* Weekly Elections' card, without the time to ask again, as text to compare; the time is returned */
static char *card_text(JsonObject *c, guint *again) {
  *again = (guint)num(c, "tick");
  json_object_remove_member(c, "tick");
  JsonNode *n = json_node_init_object(json_node_alloc(), c);
  char *text = json_to_string(n, FALSE);
  json_node_unref(n);
  return text;
}
/* it asks the server while the start screen is up: look again until it has its answer, then now and then */
static gboolean card_again(gpointer p) {
  App *app = p;
  app->card_timer = 0;
  JsonNode *keep;
  JsonArray *all = choices(app, &keep);
  if (!all) return G_SOURCE_REMOVE;
  guint again;
  char *now = card_text(at(all, 0), &again);
  json_node_unref(keep);
  if (app->choice == 0 && g_strcmp0(now, app->card)) fill_start(app);
  else if (again) app->card_timer = g_timeout_add(again, card_again, app);
  g_free(now);
  return G_SOURCE_REMOVE;
}
static void fill_start(App *app) {
  GtkWidget *host = app->start;
  empty(host);
  JsonNode *keep;
  JsonArray *all = choices(app, &keep);
  if (!all) return;
  guint n = json_array_get_length(all);
  if (app->choice >= n) app->choice = 0;
  JsonObject *c = at(all, app->choice);
  JsonNode *args = engine_json_picture(app, str(c, "id"));
  guint again;
  g_free(app->card);
  app->card = card_text(at(all, 0), &again);
  if (app->card_timer) g_source_remove(app->card_timer);
  app->card_timer = again ? g_timeout_add(again, card_again, app) : 0;

  GtkWidget *carousel = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0), *back = gtk_button_new_from_icon_name("go-previous-symbolic"), *on = gtk_button_new_from_icon_name("go-next-symbolic");
  GtkWidget *middle = column(10), *picture = gtk_drawing_area_new(), *frame = column(0);
  gtk_widget_set_vexpand(carousel, TRUE);
  for (int i = 0; i < 2; i++) {
    GtkWidget *b = i ? on : back;
    gtk_widget_set_valign(b, GTK_ALIGN_CENTER);
    g_signal_connect(b, "clicked", i ? G_CALLBACK(on_next) : G_CALLBACK(on_prev), app);
  }
  spoken(back, tr(app, "menu.back"));
  spoken(on, tr(app, "wiz.next"));
  gtk_drawing_area_set_content_width(GTK_DRAWING_AREA(picture), 520);
  gtk_drawing_area_set_content_height(GTK_DRAWING_AREA(picture), 290);
  if (args) gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(picture), draw_choice, json_object_ref(json_node_get_object(args)), (GDestroyNotify)json_object_unref);
  spoken(picture, str(c, "name"));
  gtk_widget_add_css_class(frame, "card");
  gtk_widget_set_overflow(frame, GTK_OVERFLOW_HIDDEN);
  gtk_widget_set_halign(frame, GTK_ALIGN_CENTER);
  if (!strcmp(str(c, "id"), "weekly")) { /* who is standing, along the foot of the map */
    GtkWidget *over = gtk_overlay_new(), *line = row();
    JsonArray *who = arr(c, "faces");
    for (guint i = 0; i < json_array_get_length(who); i++) {
      GtkWidget *face = portrait_of(app, at(who, i), 68);
      ((Portrait *)g_object_get_data(G_OBJECT(face), "portrait"))->ringed = TRUE;
      spoken(face, str(at(who, i), "text"));
      gtk_box_append(GTK_BOX(line), face);
    }
    gtk_widget_set_halign(line, GTK_ALIGN_CENTER);
    gtk_widget_set_valign(line, GTK_ALIGN_END);
    gtk_widget_set_margin_bottom(line, 12);
    gtk_overlay_set_child(GTK_OVERLAY(over), picture);
    gtk_overlay_add_overlay(GTK_OVERLAY(over), line);
    gtk_box_append(GTK_BOX(frame), over);
  } else gtk_box_append(GTK_BOX(frame), picture);
  gtk_widget_set_hexpand(middle, TRUE);
  gtk_widget_set_valign(middle, GTK_ALIGN_CENTER);
  gtk_box_append(GTK_BOX(middle), frame);
  GtkWidget *name = label(str(c, "name"), "title-1"), *desc = label(str(c, "desc"), "dim-label"), *go = gtk_button_new_with_label(tr(app, "menu.start"));
  gtk_label_set_xalign(GTK_LABEL(name), 0.5);
  gtk_label_set_xalign(GTK_LABEL(desc), 0.5);
  gtk_widget_add_css_class(go, "suggested-action");
  gtk_widget_add_css_class(go, "pill");
  gtk_widget_set_halign(go, GTK_ALIGN_CENTER);
  g_object_set_data_full(G_OBJECT(go), "map", g_strdup(str(c, "id")), g_free);
  g_signal_connect(go, "clicked", G_CALLBACK(on_go), app);
  gtk_box_append(GTK_BOX(middle), name);
  gtk_box_append(GTK_BOX(middle), desc);
  gtk_box_append(GTK_BOX(middle), go);
  gtk_box_append(GTK_BOX(carousel), back);
  gtk_box_append(GTK_BOX(carousel), middle);
  gtk_box_append(GTK_BOX(carousel), on);
  gtk_box_append(GTK_BOX(host), carousel);

  GtkWidget *dots = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 2);
  gtk_widget_set_halign(dots, GTK_ALIGN_CENTER);
  for (guint i = 0; i < n; i++) {
    GtkWidget *b = gtk_button_new(), *dot = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_widget_add_css_class(dot, "dot");
    if (i == app->choice) gtk_widget_add_css_class(dot, "on");
    gtk_widget_set_valign(dot, GTK_ALIGN_CENTER);
    gtk_widget_set_halign(dot, GTK_ALIGN_CENTER);
    gtk_button_set_child(GTK_BUTTON(b), dot);
    gtk_widget_add_css_class(b, "flat");
    gtk_widget_add_css_class(b, "circular");
    spoken(b, str(at(all, i), "name"));
    g_object_set_data(G_OBJECT(b), "at", GINT_TO_POINTER(i));
    g_signal_connect(b, "clicked", G_CALLBACK(on_dot), app);
    gtk_box_append(GTK_BOX(dots), b);
  }
  gtk_box_append(GTK_BOX(host), dots);

  GtkWidget *foot = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 12), *import = gtk_button_new_with_label(tr(app, "menu.import"));
  gtk_widget_set_halign(foot, GTK_ALIGN_CENTER);
  g_signal_connect(import, "clicked", G_CALLBACK(on_import), app);
  gtk_box_append(GTK_BOX(foot), import);
  gtk_box_append(GTK_BOX(foot), gtk_link_button_new_with_label("https://github.com/buildershedd/electoralabomination/releases", tr(app, "dl.releases")));
  gtk_box_append(GTK_BOX(foot), gtk_link_button_new_with_label("https://discord.gg/9rtue9q8xJ", tr(app, "menu.discord")));
  gtk_box_append(GTK_BOX(host), foot);
  if (args) json_node_unref(args);
  json_node_unref(keep);
}
static gboolean on_window_key(GtkEventControllerKey *c, guint key, guint code, GdkModifierType mods, App *app) {
  if (mods & (GDK_CONTROL_MASK | GDK_ALT_MASK) || app->dialog || strcmp(adw_view_stack_get_visible_child_name(ADW_VIEW_STACK(app->stack)), "start")) return FALSE;
  if (key != GDK_KEY_Left && key != GDK_KEY_Right) return FALSE;
  pick_choice(app, (int)app->choice + (key == GDK_KEY_Left ? -1 : 1));
  return TRUE;
}
/* ── putting it together ── */
/* the map alone, after a stroke of the brush */
static void remap(App *app) {
  map_free(app->map);
  app->map = app->paint ? map_borders(app->cache) : NULL;
  if (!app->paint) world_load(app->world);
  gtk_widget_set_visible(app->mapcard, app->paint ? app->map->shapes->len > 0 : !world_empty(app->world));
  gtk_widget_queue_draw(app->drawing);
}
typedef enum { T_FLAT, T_GLOBE, T_ADD, T_OTHER, T_CLEAR, T_SELECT, T_CITIES, T_TOWNS, T_ROADS, TOOL_COUNT } Tool;
static void save_pref(App *app, const char *key, JsonNode *value) {
  JsonObject *item = json_object_new(), *args = json_object_new();
  json_object_set_string_member(args, "key", key);
  json_object_set_string_member(item, "action", "ui.pref");
  json_object_set_object_member(item, "args", args);
  JsonNode *out = engine_page_act(app->ea, item, value);
  if (out) json_node_unref(out);
  json_object_unref(item);
}
static void on_tool(GtkToggleButton *b, App *app) {
  Tools *t = world_tools(app->world);
  Tool which = (Tool)GPOINTER_TO_INT(g_object_get_data(G_OBJECT(b), "which"));
  gboolean on = gtk_toggle_button_get_active(b);
  if ((which == T_FLAT || which == T_GLOBE) && !on) return;
  switch (which) {
  case T_FLAT: case T_GLOBE: save_pref(app, "mapView", json_node_init_string(json_node_alloc(), which == T_GLOBE ? "globe" : "flat")); break;
  case T_OTHER: save_pref(app, "otherLand", json_node_init_boolean(json_node_alloc(), on)); break;
  case T_CLEAR: save_pref(app, "clearMap", json_node_init_boolean(json_node_alloc(), on)); break;
  case T_ADD: t->adding = on; break;
  case T_SELECT:
    t->selecting = on;
    if (on) gtk_widget_grab_focus(app->drawing);
    break;
  case T_CITIES: t->cities = on; break;
  case T_TOWNS: t->towns = on; break;
  default: t->roads = on; break;
  }
  changed(app);
}
/* under the map: its tools. See-through is the globe's. The borders editor has its own, beside it. */
static void fill_maptools(App *app) {
  GtkWidget *focused = gtk_window_get_focus(GTK_WINDOW(gtk_widget_get_root(app->maptools)));
  int had = focused && gtk_widget_is_ancestor(focused, app->maptools) ? GPOINTER_TO_INT(g_object_get_data(G_OBJECT(focused), "which")) : -1;
  empty(app->maptools);
  if (app->paint) return;
  Tools *t = world_tools(app->world);
  static const char *KEY[TOOL_COUNT] = { "view.flat", "view.globe", "view.addLand", "view.otherLand", "view.clear", "px.select", "map.cities", "map.towns", "map.roads" };
  const gboolean on[TOOL_COUNT] = { !t->globe, t->globe, t->adding, t->other_land, t->see_through, t->selecting, t->cities, t->towns, t->roads };
  /* two rows: how the map is shown, and what's marked on it */
  GtkWidget *rows = column(6), *line = NULL, *group = NULL, *refocus = NULL;
  for (int i = 0; i < TOOL_COUNT; i++) {
    if (i == T_CLEAR && !t->globe) continue;
    if (i == T_FLAT || i == T_CITIES) {
      line = row();
      gtk_box_set_spacing(GTK_BOX(line), 6);
      gtk_box_append(GTK_BOX(rows), line);
    }
    /* Flat/Globe and Cities/Towns/Roads are each one linked group */
    if (i != T_GLOBE && i != T_TOWNS && i != T_ROADS) {
      group = row();
      gtk_box_set_spacing(GTK_BOX(group), 0);
      gtk_widget_add_css_class(group, "linked");
      gtk_widget_set_halign(group, GTK_ALIGN_START);
      gtk_box_append(GTK_BOX(line), group);
    }
    GtkWidget *b = gtk_toggle_button_new_with_label(tr(app, KEY[i]));
    gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(b), on[i]);
    g_object_set_data(G_OBJECT(b), "which", GINT_TO_POINTER(i));
    g_signal_connect(b, "toggled", G_CALLBACK(on_tool), app);
    gtk_box_append(GTK_BOX(group), b);
    if (i == had) refocus = b;
  }
  gtk_box_append(GTK_BOX(app->maptools), rows);
  if (refocus && !t->selecting) gtk_widget_grab_focus(refocus);
}
static void replace_json(JsonNode **slot, JsonNode *now) {
  if (*slot) json_node_unref(*slot);
  *slot = now;
}

static void refresh(App *app) {
  if (read_prefs(app)) {
    if (kept) g_hash_table_remove_all(kept);
    fill_header(app);
    fill_start(app);
    fill_prefs(app);
    arrange(app);
  }
  fill_page(app); /* first: a page may show a result of its own */
  fill_log(app);
  replace_json(&app->results, engine_json(app->ea, "results", NULL));
  replace_json(&app->screen, engine_json(app->ea, "screen", NULL));
  remap(app);
  gtk_widget_set_visible(app->finding, !app->paint);
  gtk_widget_set_visible(app->aside, !app->paint);
  gtk_widget_set_visible(app->lower, !app->paint);
  gtk_widget_set_visible(app->zooms, TRUE);
  gtk_widget_set_vexpand(app->mapsec, app->paint);
  /* a long list beside the map mustn't stretch it */
  gtk_widget_set_valign(app->mapcol, app->paint ? GTK_ALIGN_FILL : GTK_ALIGN_START);
  if (app->tick_ms) { /* a count or a simulation in motion: only what moves */
    if (app->results && app->screen) {
      JsonObject *r = json_node_get_object(app->results), *s = json_node_get_object(app->screen);
      gtk_label_set_text(GTK_LABEL(app->headline), str(r, "headline"));
      gtk_label_set_text(GTK_LABEL(app->sub), str(r, "sub"));
      empty(app->seatbar);
      gtk_box_append(GTK_BOX(app->seatbar), bar_of(s, "bar", num(s, "total"), num(s, "majority"), str(s, "majorityText"), str(r, "headline")));
    }
    return;
  }
  fill_maptools(app);
  if (!beside(app->page)) {
    fill_settings(app);
    fill_parties(app);
  }
  fill_tiles(app);
  fill_results(app);
  fill_menu(app);
}

static GtkWidget *scrolled(GtkWidget *child, int width, int height) {
  GtkWidget *s = gtk_scrolled_window_new();
  gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(s), child);
  if (width) gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(s), GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);
  gtk_widget_set_size_request(s, width ? width : -1, height ? height : -1);
  return s;
}
/* these outlive the arrangement holding them */
static void unparent(GtkWidget *w) {
  GtkWidget *p = gtk_widget_get_parent(w);
  if (!p) return;
  if (GTK_IS_VIEWPORT(p)) gtk_viewport_set_child(GTK_VIEWPORT(p), NULL);
  else gtk_box_remove(GTK_BOX(p), w);
}
/* where the sidebar, the settings and the prompt go, by layout */
static void arrange(App *app) {
  gboolean panelled = app->page && !strcmp(app->page, "settings") ? FALSE : beside(app->page);
  gboolean across = !panelled && (app->layout == LAY_RIBBON || app->layout == LAY_CLASSIC);
  unparent(app->settings);
  unparent(app->parties);
  unparent(app->side);
  unparent(app->main);
  unparent(app->tiles);
  unparent(app->prompt);
  if (beside(app->page) && !app->dialog) unparent(app->panel);
  empty(app->editor);
  empty(app->side);
  gtk_orientable_set_orientation(GTK_ORIENTABLE(app->settings), app->layout == LAY_CLASSIC && across ? GTK_ORIENTATION_HORIZONTAL : GTK_ORIENTATION_VERTICAL);
  gtk_box_append(GTK_BOX(app->editor), app->tiles);
  gtk_widget_set_visible(app->tiles, app->layout == LAY_NEO && !panelled);
  if (across) {
    GtkWidget *top = gtk_scrolled_window_new();
    gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(top), app->settings);
    gtk_scrolled_window_set_propagate_natural_height(GTK_SCROLLED_WINDOW(top), TRUE);
    gtk_scrolled_window_set_max_content_height(GTK_SCROLLED_WINDOW(top), 240);
    gtk_box_append(GTK_BOX(app->editor), top);
    gtk_box_append(GTK_BOX(app->editor), gtk_separator_new(GTK_ORIENTATION_HORIZONTAL));
  }
  GtkWidget *both = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
  gtk_widget_set_vexpand(both, TRUE);
  GtkWidget *side = NULL;
  if (panelled) {
    gtk_box_append(GTK_BOX(app->side), app->panel);
    side = app->side;
  } else if (!across && app->layout != LAY_COMMAND && !app->hidden) {
    GtkWidget *inside = column(18);
    gtk_box_append(GTK_BOX(inside), app->settings);
    gtk_box_append(GTK_BOX(inside), app->parties);
    gtk_widget_add_css_class(inside, "inside");
    GtkWidget *s = scrolled(inside, 320, 0);
    gtk_widget_set_vexpand(s, TRUE);
    gtk_box_append(GTK_BOX(app->side), s);
    side = app->side;
  }
  if (side && app->layout != LAY_BALLOT) gtk_box_append(GTK_BOX(both), side);
  gtk_box_append(GTK_BOX(both), app->main);
  if (side && app->layout == LAY_BALLOT) gtk_box_append(GTK_BOX(both), side);
  gtk_box_append(GTK_BOX(app->editor), both);
  if (app->layout == LAY_COMMAND && !app->page) gtk_box_append(GTK_BOX(app->editor), app->prompt);
}

static const char *STYLE =
  ".swatch{border-radius:2px;} .numeric{font-feature-settings:'tnum';} .pad{padding:14px;}"
  ".inside{padding:14px 14px 24px;} .side{background:@sidebar_bg_color;}"
  ".answers{padding:6px 10px;} .answers checkbutton{padding:7px 0;}"
  ".party{padding:8px 10px;border-bottom:1px solid alpha(currentColor,0.1);} .party button{min-width:30px;}"
  ".finding{font-size:2.3em;font-weight:800;} .lead{font-weight:700;} button.line{padding:6px 4px;font-weight:400;}"
  ".dot{min-width:7px;min-height:7px;border-radius:4px;background:alpha(currentColor,0.25);} .dot.on{background:currentColor;}"
  ".log{font-family:monospace;padding:8px;}";

static void on_again_action(GSimpleAction *a, GVariant *v, gpointer app) { if (!((App *)app)->intro) act_again(app); }
static void on_undo_action(GSimpleAction *a, GVariant *v, gpointer app) { if (!((App *)app)->intro) act_undo(app); }

static GtkWidget *keep(GtkWidget *w) { return g_object_ref_sink(w); }

static void activate(GtkApplication *gapp, App *app) {
  app->css = g_string_new(STYLE);
  app->provider = gtk_css_provider_new();
  gtk_css_provider_load_from_string(app->provider, app->css->str);
  gtk_style_context_add_provider_for_display(gdk_display_get_default(), GTK_STYLE_PROVIDER(app->provider), GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
  app->window = GTK_WINDOW(adw_application_window_new(gapp));
  gtk_window_set_title(app->window, "elabs");
  gtk_window_set_default_size(app->window, 1280, 800);

  app->bar = ADW_HEADER_BAR(adw_header_bar_new());
  app->stack = adw_view_stack_new();
  app->start = keep(column(8));
  gtk_widget_set_margin_start(app->start, 24);
  gtk_widget_set_margin_end(app->start, 24);
  gtk_widget_set_margin_bottom(app->start, 24);
  app->prefs_page = adw_bin_new();
  app->editor = column(0);
  adw_view_stack_add_named(ADW_VIEW_STACK(app->stack), app->start, "start");
  adw_view_stack_add_named(ADW_VIEW_STACK(app->stack), app->editor, "editor");
  adw_view_stack_add_named(ADW_VIEW_STACK(app->stack), app->prefs_page, "prefs");
  GtkWidget *view = adw_toolbar_view_new();
  adw_toolbar_view_add_top_bar(ADW_TOOLBAR_VIEW(view), GTK_WIDGET(app->bar));
  adw_toolbar_view_set_content(ADW_TOOLBAR_VIEW(view), app->stack);
  adw_toolbar_view_set_top_bar_style(ADW_TOOLBAR_VIEW(view), ADW_TOOLBAR_RAISED);
  app->over = gtk_overlay_new();
  gtk_overlay_set_child(GTK_OVERLAY(app->over), view);
  adw_application_window_set_content(ADW_APPLICATION_WINDOW(app->window), app->over);
  GtkEventController *first = gtk_event_controller_key_new();
  gtk_event_controller_set_propagation_phase(first, GTK_PHASE_CAPTURE);
  g_signal_connect(first, "key-pressed", G_CALLBACK(on_intro_key), app);
  gtk_widget_add_controller(GTK_WIDGET(app->window), first);
  GtkEventController *arrows = gtk_event_controller_key_new();
  g_signal_connect(arrows, "key-pressed", G_CALLBACK(on_window_key), app);
  gtk_widget_add_controller(GTK_WIDGET(app->window), arrows);

  /* the sidebar */
  app->side = keep(column(0));
  gtk_widget_set_hexpand(app->side, FALSE); /* whatever its controls ask */
  gtk_widget_add_css_class(app->side, "side");
  app->settings = keep(column(18));
  app->parties = keep(column(8));
  app->tiles = keep(row());
  gtk_widget_set_margin_start(app->tiles, 14);
  gtk_widget_set_margin_end(app->tiles, 14);
  gtk_widget_set_margin_top(app->tiles, 10);

  /* the page of results */
  GtkWidget *page = column(18);
  gtk_widget_set_margin_start(page, 24);
  gtk_widget_set_margin_end(page, 24);
  gtk_widget_set_margin_top(page, 18);
  gtk_widget_set_margin_bottom(page, 24);
  app->finding = column(8);
  app->headline = label("", "finding");
  app->sub = label("", "dim-label");
  app->seatbar = column(0);
  app->buttons = row();
  GtkWidget *found = row(), *told = column(4);
  app->winner = column(0);
  gtk_widget_set_hexpand(told, TRUE);
  gtk_box_append(GTK_BOX(told), app->headline);
  gtk_box_append(GTK_BOX(told), app->sub);
  gtk_box_append(GTK_BOX(found), app->winner);
  gtk_box_append(GTK_BOX(found), told);
  gtk_box_append(GTK_BOX(app->finding), found);
  gtk_box_append(GTK_BOX(app->finding), app->seatbar);
  gtk_box_append(GTK_BOX(app->finding), app->buttons);
  app->mapsec = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 18);
  app->mapcol = column(10);
  gtk_widget_set_hexpand(app->mapcol, TRUE);
  app->maptools = row();
  app->drawing = gtk_drawing_area_new();
  gtk_widget_set_vexpand(app->drawing, TRUE);
  gtk_widget_set_size_request(app->drawing, 360, 380);
  spoken(app->drawing, tr(app, "map.region"));
  gtk_drawing_area_set_draw_func(GTK_DRAWING_AREA(app->drawing), draw_map, app, NULL);
  gtk_widget_set_focusable(app->drawing, TRUE);
  GtkEventController *steer = gtk_event_controller_key_new();
  g_signal_connect(steer, "key-pressed", G_CALLBACK(on_map_key), app);
  gtk_widget_add_controller(app->drawing, steer);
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
  app->mapcard = gtk_overlay_new();
  gtk_widget_add_css_class(app->mapcard, "card");
  gtk_widget_set_overflow(app->mapcard, GTK_OVERFLOW_HIDDEN);
  gtk_widget_set_vexpand(app->mapcard, TRUE);
  gtk_overlay_set_child(GTK_OVERLAY(app->mapcard), app->drawing);
  app->zooms = column(6);
  gtk_widget_set_halign(app->zooms, GTK_ALIGN_END);
  gtk_widget_set_valign(app->zooms, GTK_ALIGN_START);
  gtk_widget_set_margin_top(app->zooms, 8);
  gtk_widget_set_margin_end(app->zooms, 8);
  const struct { const char *icon, *key; GCallback f; } z[] = { { "zoom-in-symbolic", "bd.zoomIn", G_CALLBACK(zoom_in) }, { "zoom-out-symbolic", "bd.zoomOut", G_CALLBACK(zoom_out) }, { "zoom-fit-best-symbolic", "bd.fit", G_CALLBACK(zoom_fit) } };
  for (int i = 0; i < 3; i++) {
    GtkWidget *b = gtk_button_new_from_icon_name(z[i].icon);
    gtk_widget_add_css_class(b, "osd");
    gtk_widget_add_css_class(b, "circular");
    gtk_widget_set_tooltip_text(b, tr(app, z[i].key));
    spoken(b, tr(app, z[i].key));
    g_signal_connect(b, "clicked", z[i].f, app);
    gtk_box_append(GTK_BOX(app->zooms), b);
  }
  gtk_overlay_add_overlay(GTK_OVERLAY(app->mapcard), app->zooms);
  gtk_box_append(GTK_BOX(app->mapcol), app->mapcard);
  gtk_box_append(GTK_BOX(app->mapcol), app->maptools);
  app->aside = column(12);
  gtk_widget_set_size_request(app->aside, 327, -1);
  gtk_widget_set_hexpand(app->aside, FALSE);
  gtk_widget_set_valign(app->aside, GTK_ALIGN_START);
  gtk_box_append(GTK_BOX(app->mapsec), app->mapcol);
  gtk_box_append(GTK_BOX(app->mapsec), app->aside);
  app->lower = column(18);
  gtk_box_append(GTK_BOX(page), app->finding);
  gtk_box_append(GTK_BOX(page), app->mapsec);
  gtk_box_append(GTK_BOX(page), app->lower);
  app->main = keep(scrolled(page, 0, 0));
  gtk_widget_set_hexpand(app->main, TRUE);
  gtk_widget_set_vexpand(app->main, TRUE);

  /* the open screen: its title and Back, then its controls */
  app->slots = g_ptr_array_new_with_free_func(slot_free);
  app->zoom = 1;
  app->items = column(6);
  gtk_widget_set_margin_end(app->items, 4);
  app->panel = keep(column(8));
  gtk_widget_set_margin_start(app->panel, 14);
  gtk_widget_set_margin_end(app->panel, 14);
  gtk_widget_set_margin_top(app->panel, 10);
  gtk_widget_set_margin_bottom(app->panel, 10);
  GtkWidget *head = row();
  app->panel_back = gtk_button_new_with_label("");
  g_signal_connect(app->panel_back, "clicked", G_CALLBACK(on_back), app);
  app->panel_title = label("", "title-4");
  gtk_widget_set_hexpand(app->panel_title, TRUE);
  gtk_box_append(GTK_BOX(head), app->panel_back);
  gtk_box_append(GTK_BOX(head), app->panel_title);
  gtk_box_append(GTK_BOX(app->panel), head);
  GtkWidget *list = scrolled(app->items, 360, 0);
  gtk_widget_set_vexpand(list, TRUE);
  gtk_box_append(GTK_BOX(app->panel), list);

  /* Command's prompt */
  app->prompt = keep(column(4));
  gtk_widget_set_margin_start(app->prompt, 14);
  gtk_widget_set_margin_end(app->prompt, 14);
  gtk_widget_set_margin_bottom(app->prompt, 10);
  app->entry = gtk_entry_new();
  app->log = label("", "log");
  gtk_label_set_yalign(GTK_LABEL(app->log), 1);
  GtkWidget *logs = scrolled(app->log, 0, 150);
  gtk_widget_add_css_class(logs, "card");
  gtk_entry_set_placeholder_text(GTK_ENTRY(app->entry), tr(app, "cli.prompt"));
  spoken(app->entry, tr(app, "cli.prompt"));
  g_signal_connect(app->entry, "activate", G_CALLBACK(on_command), app);
  GtkEventController *keys = gtk_event_controller_key_new();
  gtk_event_controller_set_propagation_phase(keys, GTK_PHASE_CAPTURE);
  g_signal_connect(keys, "key-pressed", G_CALLBACK(on_command_key), app);
  gtk_widget_add_controller(app->entry, keys);
  gtk_box_append(GTK_BOX(app->prompt), logs);
  gtk_box_append(GTK_BOX(app->prompt), app->entry);

  const GActionEntry actions[] = { { "again", on_again_action, NULL, NULL, NULL, { 0 } }, { "undo", on_undo_action, NULL, NULL, NULL, { 0 } } };
  g_action_map_add_action_entries(G_ACTION_MAP(gapp), actions, G_N_ELEMENTS(actions), app);
  gtk_application_set_accels_for_action(gapp, "app.again", (const char *[]){ "<Control>r", NULL });
  gtk_application_set_accels_for_action(gapp, "app.undo", (const char *[]){ "<Control>z", NULL });

  /* $EA_PAGE: a screen to open at once (parties, simulate, borders…); $EA_VIEW=editor skips the start screen */
  const char *page_env = g_getenv("EA_PAGE"), *view_env = g_getenv("EA_VIEW");
  refresh(app); /* fills and arranges: nothing has been read yet */
  if (page_env && *page_env) open_page(app, page_env);
  else if (view_env) show_view(app, view_env);
  gtk_window_present(app->window);
  if (!(page_env && *page_env) && !view_env) start_intro(app, engine_intro_due(app->ea), FALSE);
  look_for_update(app);
}

/* a file from the file manager or the command line: into the window there is, else the one this makes */
static void on_open_files(GApplication *gapp, GFile **files, int n, const char *hint, App *app) {
  if (app->window) gtk_window_present(app->window);
  else g_application_activate(gapp);
  if (n > 0) open_scenario(app, files[0]);
}

int main(int argc, char **argv) {
  App app = { 0 };
  char *lang = engine_system_lang(), *data = engine_find_data();
  app.ea = engine_new(data, lang);
  app.data = data;
  g_free(lang);
  if (!app.ea) return 1;
  app.cache = map_cache_new(app.ea);
  app.world = world_new(app.ea);
  AdwApplication *gapp = adw_application_new("com.buildershedd.electoralabomination", G_APPLICATION_HANDLES_OPEN);
  g_signal_connect(gapp, "activate", G_CALLBACK(activate), &app);
  g_signal_connect(gapp, "open", G_CALLBACK(on_open_files), &app);
  int status = g_application_run(G_APPLICATION(gapp), argc, argv);
  g_object_unref(gapp);
  if (app.pending) g_source_remove(app.pending);
  if (app.frames) g_source_remove(app.frames);
  intro_free(app.intro); /* closed while it played: it will play next time */
  g_free(app.data);
  map_free(app.map);
  map_cache_free(app.cache);
  world_free(app.world);
  engine_free(app.ea);
  return status;
}
