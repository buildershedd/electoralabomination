#include "world.h"
#include "../../common/geo.h"
#include <string.h>

typedef struct { int n; double *ll; } Line;
typedef struct {
  char *place;
  int kind, inside; /* 0 land off the map, 1 a place, 2 a constituency kept within its place */
  double fill[4];
  GArray *rings;    /* Line */
} Piece;
typedef struct { double lon, lat, from; gboolean city, capital; char *name; } City;
typedef struct { int kind; double from; Line line; } Road;

struct World {
  Engine *e;
  Tools tools;
  char *key, *frame;
  GArray *pieces;    /* Piece */
  GPtrArray *within; /* GArray of Line */
  GArray *lines;     /* Line */
  GArray *cities;    /* City */
  GArray *roads;     /* Road */
  double box[4];
  GeoView view;
  gboolean fitted, moved, asked;
  double w, h;
  /* a point to each place, for the keys */
  GPtrArray *ids;
  GArray *at;
  int cursor;
  char *cursor_name;
  /* scratch for drawing */
  GArray *xy, *counts;
};

static const double INK[4] = { 0.07, 0.07, 0.07, 1 };

static void line_clear(gpointer p) { g_free(((Line *)p)->ll); }
static GArray *lines_new(void) {
  GArray *a = g_array_new(FALSE, FALSE, sizeof(Line));
  g_array_set_clear_func(a, line_clear);
  return a;
}
static void piece_clear(gpointer p) {
  g_free(((Piece *)p)->place);
  g_array_unref(((Piece *)p)->rings);
}

static JsonArray *arr(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_ARRAY(n) ? json_node_get_array(n) : NULL;
}
static guint len(JsonArray *a) { return a ? json_array_get_length(a) : 0; }
static double element(JsonArray *a, guint i) { return i < len(a) ? json_array_get_double_element(a, i) : 0; }
static const char *text_at(JsonArray *a, guint i) {
  JsonNode *n = i < len(a) ? json_array_get_element(a, i) : NULL;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? json_node_get_string(n) : "";
}

static Line line_of(JsonArray *a, guint from) {
  Line l = { (int)(len(a) - from) / 2, NULL };
  l.ll = g_new(double, 2 * l.n + 1);
  for (int i = 0; i < 2 * l.n; i++) l.ll[i] = element(a, from + (guint)i);
  return l;
}
static void add_lines(GArray *to, JsonArray *lists) {
  for (guint i = 0; i < len(lists); i++) {
    Line l = line_of(json_array_get_array_element(lists, i), 0);
    g_array_append_val(to, l);
  }
}

World *world_new(Engine *e) {
  World *w = g_new0(World, 1);
  w->e = e;
  w->tools.other_land = TRUE;
  w->pieces = g_array_new(FALSE, FALSE, sizeof(Piece));
  g_array_set_clear_func(w->pieces, piece_clear);
  w->within = g_ptr_array_new_with_free_func((GDestroyNotify)g_array_unref);
  w->lines = lines_new();
  w->cities = g_array_new(FALSE, FALSE, sizeof(City));
  w->roads = g_array_new(FALSE, FALSE, sizeof(Road));
  w->ids = g_ptr_array_new_with_free_func(g_free);
  w->at = g_array_new(FALSE, FALSE, sizeof(double));
  w->xy = g_array_new(FALSE, FALSE, sizeof(double));
  w->counts = g_array_new(FALSE, FALSE, sizeof(int));
  w->cursor = -1;
  return w;
}
void world_free(World *w) {
  if (!w) return;
  g_array_unref(w->pieces);
  g_ptr_array_unref(w->within);
  g_array_unref(w->lines);
  for (guint i = 0; i < w->cities->len; i++) g_free(g_array_index(w->cities, City, i).name);
  for (guint i = 0; i < w->roads->len; i++) g_free(g_array_index(w->roads, Road, i).line.ll);
  g_array_unref(w->cities);
  g_array_unref(w->roads);
  g_ptr_array_unref(w->ids);
  g_array_unref(w->at);
  g_array_unref(w->xy);
  g_array_unref(w->counts);
  g_free(w->key);
  g_free(w->frame);
  g_free(w->cursor_name);
  g_free(w);
}
Tools *world_tools(World *w) { return &w->tools; }
gboolean world_empty(const World *w) { return !w->pieces->len; }

void world_read_prefs(World *w, const char *prefs) {
  JsonNode *n = prefs && *prefs ? json_from_string(prefs, NULL) : NULL;
  if (n && JSON_NODE_HOLDS_OBJECT(n)) {
    JsonObject *o = json_node_get_object(n);
    w->tools.globe = !g_strcmp0(json_object_get_string_member_with_default(o, "mapView", "flat"), "globe");
    w->tools.other_land = json_object_get_boolean_member_with_default(o, "otherLand", TRUE);
    w->tools.see_through = json_object_get_boolean_member_with_default(o, "clearMap", FALSE);
  }
  if (n) json_node_unref(n);
}

/* each place's middle: of its largest ring, over all its pieces */
static void middles(World *w) {
  GHashTable *seen = g_hash_table_new(g_str_hash, g_str_equal);
  GArray *size = g_array_new(FALSE, FALSE, sizeof(double));
  g_ptr_array_set_size(w->ids, 0);
  g_array_set_size(w->at, 0);
  for (guint i = 0; i < w->pieces->len; i++) {
    Piece *p = &g_array_index(w->pieces, Piece, i);
    if (!p->kind) continue;
    for (guint k = 0; k < p->rings->len; k++) {
      Line *r = &g_array_index(p->rings, Line, k);
      double a = 1e9, b = 1e9, c = -1e9, d = -1e9;
      for (int v = 0; v < r->n; v++) {
        a = MIN(a, r->ll[2 * v]), c = MAX(c, r->ll[2 * v]);
        b = MIN(b, r->ll[2 * v + 1]), d = MAX(d, r->ll[2 * v + 1]);
      }
      double s = (c - a) * (d - b), mid[2] = { (a + c) / 2, (b + d) / 2 };
      gpointer n = g_hash_table_lookup(seen, p->place);
      if (!n) {
        g_ptr_array_add(w->ids, g_strdup(p->place));
        g_hash_table_insert(seen, p->place, GUINT_TO_POINTER(w->ids->len));
        g_array_append_val(size, s);
        g_array_append_vals(w->at, mid, 2);
      } else {
        guint j = GPOINTER_TO_UINT(n) - 1;
        if (s > g_array_index(size, double, j)) {
          g_array_index(size, double, j) = s;
          g_array_index(w->at, double, 2 * j) = mid[0];
          g_array_index(w->at, double, 2 * j + 1) = mid[1];
        }
      }
    }
  }
  g_hash_table_unref(seen);
  g_array_unref(size);
}

static void load_refs(World *w) {
  JsonNode *n = engine_json(w->e, "mapWorldRefs", NULL);
  if (n && JSON_NODE_HOLDS_OBJECT(n)) {
    JsonArray *places = arr(json_node_get_object(n), "places"), *roads = arr(json_node_get_object(n), "roads");
    for (guint i = 0; i < len(places); i++) {
      JsonArray *p = json_array_get_array_element(places, i);
      City c = { element(p, 0), element(p, 1), element(p, 3), element(p, 4) == 1 || element(p, 5) >= 100, element(p, 4) == 1, g_strdup(text_at(p, 2)) };
      g_array_append_val(w->cities, c);
    }
    for (guint i = 0; i < len(roads); i++) {
      JsonArray *r = json_array_get_array_element(roads, i);
      if (len(r) < 6) continue;
      Road road = { CLAMP((int)element(r, 0), 0, 2), element(r, 1), line_of(r, 2) };
      g_array_append_val(w->roads, road);
    }
  }
  if (n) json_node_unref(n);
}

void world_load(World *w) {
  JsonNode *now = engine_json(w->e, "mapWorld", w->key ? w->key : "");
  if (now && JSON_NODE_HOLDS_OBJECT(now)) {
    JsonObject *o = json_node_get_object(now);
    JsonArray *colors = arr(o, "colors");
    if (json_object_has_member(o, "rings")) {
      g_free(w->key);
      w->key = g_strdup(json_object_get_string_member_with_default(o, "key", ""));
      JsonArray *places = arr(o, "places"), *kinds = arr(o, "kinds"), *rings = arr(o, "rings"), *inside = arr(o, "inside"), *within = arr(o, "within");
      g_array_set_size(w->pieces, 0);
      g_ptr_array_set_size(w->within, 0);
      g_array_set_size(w->lines, 0);
      for (guint i = 0; i < len(rings); i++) {
        Piece p = { g_strdup(text_at(places, i)), (int)element(kinds, i), (int)element(inside, i), { 0 }, lines_new() };
        add_lines(p.rings, json_array_get_array_element(rings, i));
        g_array_append_val(w->pieces, p);
      }
      for (guint i = 0; i < len(within); i++) {
        GArray *mask = lines_new();
        add_lines(mask, json_array_get_array_element(within, i));
        g_ptr_array_add(w->within, mask);
      }
      add_lines(w->lines, arr(o, "lines"));
      middles(w);
      w->cursor = -1;
      /* the view is kept while land is being added */
      JsonArray *box = arr(o, "frame");
      char *frame = g_strdup_printf("%g,%g,%g,%g", element(box, 0), element(box, 1), element(box, 2), element(box, 3));
      if (g_strcmp0(frame, w->frame) && !(w->tools.adding && w->fitted)) {
        g_free(w->frame);
        w->frame = g_strdup(frame);
        for (int i = 0; i < 4; i++) w->box[i] = element(box, (guint)i);
        w->fitted = FALSE;
      }
      g_free(frame);
    }
    for (guint i = 0; i < w->pieces->len; i++) {
      Piece *p = &g_array_index(w->pieces, Piece, i);
      const char *hex = text_at(colors, i);
      unsigned v = *hex == '#' && strlen(hex) == 7 ? (unsigned)g_ascii_strtoull(hex + 1, NULL, 16) : 0xDBD9D4;
      p->fill[0] = ((v >> 16) & 255) / 255.0, p->fill[1] = ((v >> 8) & 255) / 255.0, p->fill[2] = (v & 255) / 255.0, p->fill[3] = 1;
    }
  }
  if (now) json_node_unref(now);
  if ((w->tools.cities || w->tools.towns || w->tools.roads) && !w->asked) {
    w->asked = TRUE;
    load_refs(w);
  }
}

/* one ring or line onto the screen, appended to the scratch path */
static void project(World *w, const Line *l, int back) {
  guint at = w->xy->len;
  g_array_set_size(w->xy, at + 2 * (guint)l->n);
  double *out = &g_array_index(w->xy, double, at);
  int got = geo_thin(out, geo_ring(&w->view, l->ll, l->n, out, back), 0.6);
  if (got < 2) got = 0;
  else g_array_append_val(w->counts, got);
  g_array_set_size(w->xy, at + 2 * (guint)got);
}
static void begin(World *w) {
  g_array_set_size(w->xy, 0);
  g_array_set_size(w->counts, 0);
}
static void project_all(World *w, const GArray *rings, int back) {
  for (guint i = 0; i < rings->len; i++) project(w, &g_array_index(rings, Line, i), back);
}
static void emit(World *w, const Painter *p, void *ctx, int closed, const double *fill, const double *stroke, double width) {
  if (w->counts->len) p->path(ctx, (double *)(void *)w->xy->data, (int *)(void *)w->counts->data, (int)w->counts->len, closed, fill, stroke, width);
}

void world_draw(World *w, const Painter *p, void *ctx, double width, double height, gboolean dark) {
  Tools *t = &w->tools;
  if (width < 20 || height < 20) return;
  const double LINE[4] = { dark ? 0.12 : 1, dark ? 0.12 : 1, dark ? 0.13 : 1, 1 };
  const double LAND[4] = { dark ? 0.24 : 0.89, dark ? 0.24 : 0.885, dark ? 0.25 : 0.865, 1 };
  const double SEA[4] = { dark ? 0.09 : 0.86, dark ? 0.13 : 0.905, dark ? 0.18 : 0.95, 1 };
  const double RIM[4] = { 0.55, 0.62, 0.70, 0.8 };
  if (w->view.globe != (t->globe ? 1 : 0)) w->fitted = FALSE;
  w->view.globe = t->globe ? 1 : 0;
  if (!w->fitted || (!w->moved && (w->w != width || w->h != height))) {
    geo_fit(&w->view, w->box, width, height);
    w->fitted = TRUE, w->moved = FALSE;
  }
  w->view.x = width / 2, w->view.y = height / 2;
  w->w = width, w->h = height;
  gboolean others = t->other_land || t->adding, clear = t->globe && t->see_through;
  if (t->globe) {
    if (!clear) p->circle(ctx, width / 2, height / 2, w->view.scale, SEA, NULL, 0);
    else
      for (guint i = 0; i < w->pieces->len; i++) { /* the far side, faint, through the ball */
        Piece *q = &g_array_index(w->pieces, Piece, i);
        if (q->kind == 2 || (!q->kind && !others)) continue;
        double faint[4] = { q->kind ? q->fill[0] : 0.54, q->kind ? q->fill[1] : 0.52, q->kind ? q->fill[2] : 0.49, 0.25 };
        begin(w);
        project_all(w, q->rings, 1);
        emit(w, p, ctx, 1, faint, NULL, 0);
      }
    p->circle(ctx, width / 2, height / 2, w->view.scale, NULL, RIM, 1);
  }
  int clip = -1;
  for (guint i = 0; i < w->pieces->len; i++) {
    Piece *q = &g_array_index(w->pieces, Piece, i);
    if (!q->kind && !others) continue;
    if (q->inside != clip) {
      if (clip >= 0) p->unclip(ctx);
      clip = q->inside >= 0 && q->inside < (int)w->within->len ? q->inside : -1;
      if (clip >= 0) {
        begin(w);
        project_all(w, g_ptr_array_index(w->within, (guint)clip), 0);
        p->clip(ctx, (double *)(void *)w->xy->data, (int *)(void *)w->counts->data, (int)w->counts->len);
      }
    }
    begin(w);
    project_all(w, q->rings, 0);
    emit(w, p, ctx, 1, q->kind ? q->fill : LAND, q->kind == 2 ? q->fill : LINE, q->kind ? (q->kind == 2 ? 0.5 : 1) : 0.7);
  }
  if (clip >= 0) p->unclip(ctx);
  begin(w);
  project_all(w, w->lines, 0);
  emit(w, p, ctx, 0, NULL, LINE, 0.8);

  double level = geo_level(&w->view);
  if (t->roads) {
    static const double from[3] = { 3, 4.4, 6 }, thick[3] = { 1.3, 1.0, 0.7 };
    const double road[4] = { dark ? 0.85 : 0.27, dark ? 0.83 : 0.25, dark ? 0.8 : 0.23, 0.75 };
    for (int k = 2; k >= 0; k--) {
      if (level < from[k]) continue;
      begin(w);
      for (guint i = 0; i < w->roads->len; i++) {
        Road *r = &g_array_index(w->roads, Road, i);
        double x, y;
        if (r->kind != k || r->from > level + 0.5) continue;
        if (!geo_project(&w->view, r->line.ll[0], r->line.ll[1], &x, &y) || x < -width || x > 2 * width || y < -height || y > 2 * height) continue;
        project(w, &r->line, 0);
      }
      emit(w, p, ctx, 0, NULL, road, thick[k]);
    }
  }
  if (t->cities || t->towns) {
    GArray *taken = g_array_new(FALSE, FALSE, sizeof(double));
    for (guint i = 0; i < w->cities->len && taken->len < 500; i++) {
      City *c = &g_array_index(w->cities, City, i);
      double x, y;
      if (c->from > level + (c->city ? 1 : 0.5) || !(c->city ? t->cities : t->towns)) continue;
      if (!geo_project(&w->view, c->lon, c->lat, &x, &y) || x < 0 || x > width || y < 0 || y > height) continue;
      gboolean close = FALSE;
      for (guint j = 0; j < taken->len && !close; j += 2)
        close = fabs(g_array_index(taken, double, j) - x) < 56 && fabs(g_array_index(taken, double, j + 1) - y) < 16;
      if (close) continue;
      double at[2] = { x, y };
      g_array_append_vals(taken, at, 2);
      p->circle(ctx, x, y, c->capital ? 3.5 : 2.5, INK, LINE, 1);
      p->text(ctx, c->name, x + 5, y, 0, INK, LINE);
    }
    g_array_unref(taken);
  }
  if (t->selecting && w->cursor >= 0 && w->cursor < (int)w->ids->len) {
    const char *id = g_ptr_array_index(w->ids, (guint)w->cursor);
    const double mark[4] = { dark ? 1 : 0.07, dark ? 1 : 0.07, dark ? 1 : 0.07, 1 };
    begin(w);
    for (guint i = 0; i < w->pieces->len; i++) {
      Piece *q = &g_array_index(w->pieces, Piece, i);
      if (q->kind == 1 && !strcmp(q->place, id)) project_all(w, q->rings, 0);
    }
    if (!w->counts->len) /* a place drawn as its constituencies: the outline they're kept in */
      for (guint i = 0; i < w->pieces->len; i++) {
        Piece *q = &g_array_index(w->pieces, Piece, i);
        if (q->kind == 2 && !strcmp(q->place, id) && q->inside >= 0 && q->inside < (int)w->within->len) {
          project_all(w, g_ptr_array_index(w->within, (guint)q->inside), 0);
          break;
        }
      }
    emit(w, p, ctx, 1, NULL, mark, 2.5);
    double x, y;
    if (w->cursor_name && geo_project(&w->view, g_array_index(w->at, double, 2 * w->cursor), g_array_index(w->at, double, 2 * w->cursor + 1), &x, &y))
      p->text(ctx, w->cursor_name, x, y, 1, INK, LINE);
  }
}

void world_drag(World *w, double dx, double dy) {
  if (!w->fitted) return;
  geo_pan(&w->view, dx, dy);
  w->moved = TRUE;
}
void world_zoom(World *w, double factor, double x, double y) {
  if (factor == 0) {
    w->fitted = w->moved = FALSE;
  } else if (w->fitted) {
    geo_zoom(&w->view, factor, x, y);
    w->moved = TRUE;
  }
}

static gboolean holds(const GArray *rings, double lon, double lat) {
  int in = 0;
  for (guint i = 0; i < rings->len; i++) {
    const Line *l = &g_array_index(rings, Line, i);
    in ^= geo_in_ring(l->ll, l->n, lon, lat);
  }
  return in;
}
const char *world_click(World *w, double x, double y, gboolean *add) {
  double lon, lat;
  *add = FALSE;
  if (!w->fitted || !geo_unproject(&w->view, x, y, &lon, &lat)) return NULL;
  for (guint i = w->pieces->len; i-- > 0;) {
    Piece *p = &g_array_index(w->pieces, Piece, i);
    if (!p->kind && !w->tools.adding) continue;
    if (!holds(p->rings, lon, lat)) continue;
    if (p->inside >= 0 && p->inside < (int)w->within->len && !holds(g_ptr_array_index(w->within, (guint)p->inside), lon, lat)) continue;
    *add = !p->kind;
    return p->place;
  }
  return NULL;
}

const char *world_cursor(const World *w) {
  return w->tools.selecting && w->cursor >= 0 && w->cursor < (int)w->ids->len ? g_ptr_array_index(w->ids, (guint)w->cursor) : NULL;
}
void world_step(World *w, double dx, double dy) {
  int n = (int)w->ids->len;
  if (!n || !w->fitted) return;
  double *xy = g_new(double, 2 * n);
  for (int i = 0; i < n; i++)
    if (!geo_project(&w->view, g_array_index(w->at, double, 2 * i), g_array_index(w->at, double, 2 * i + 1), &xy[2 * i], &xy[2 * i + 1]))
      xy[2 * i] = xy[2 * i + 1] = 1e9;
  w->cursor = geo_step(xy, n, w->cursor, dx, dy, w->w / 2, w->h / 2);
  g_free(xy);
  g_clear_pointer(&w->cursor_name, g_free);
  if (w->cursor >= 0) {
    JsonNode *p = engine_json(w->e, "place", g_ptr_array_index(w->ids, (guint)w->cursor));
    if (p && JSON_NODE_HOLDS_OBJECT(p)) w->cursor_name = g_strdup(json_object_get_string_member_with_default(json_node_get_object(p), "name", ""));
    if (p) json_node_unref(p);
  }
}
