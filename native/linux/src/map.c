#include "map.h"
#include <math.h>
#include <string.h>

struct MapCache {
  Engine *e;
  char *border_key;        /* which borders shapes are kept */
  JsonNode *border_shapes; /* the last EA.bordersMap answer that carried them */
};

/* the unfilled land */
static const double TILE[3] = { 0.86, 0.85, 0.83 };

static const char *str(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? json_node_get_string(n) : "";
}
static JsonArray *arr(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_ARRAY(n) ? json_node_get_array(n) : NULL;
}
static guint len(JsonArray *a) { return a ? json_array_get_length(a) : 0; }
static double element(JsonArray *a, guint i) { return i < len(a) ? json_array_get_double_element(a, i) : 0; }

void map_colour(const char *hex, double *r, double *g, double *b) {
  unsigned v = 0x888888;
  if (hex && hex[0] == '#' && strlen(hex) == 7) v = (unsigned)g_ascii_strtoull(hex + 1, NULL, 16);
  *r = ((v >> 16) & 255) / 255.0;
  *g = ((v >> 8) & 255) / 255.0;
  *b = (v & 255) / 255.0;
}

static void ring_clear(gpointer p) { g_free(((Ring *)p)->xy); }
static void shape_clear(gpointer p) {
  Shape *s = p;
  g_array_unref(s->rings);
  g_free(s->place);
}
static GArray *rings_new(void) {
  GArray *a = g_array_new(FALSE, FALSE, sizeof(Ring));
  g_array_set_clear_func(a, ring_clear);
  return a;
}

/* a flat [x, y, x, y…] list as a ring, moved and scaled */
static void add_ring(GArray *to, JsonArray *flat, double k, double tx, double ty, double ky) {
  Ring r = { (int)len(flat) / 2, NULL };
  if (r.n < 2) return;
  r.xy = g_new(float, 2 * r.n);
  for (int i = 0; i < r.n; i++) {
    r.xy[2 * i] = (float)(element(flat, 2 * i) * k + tx);
    r.xy[2 * i + 1] = (float)(element(flat, 2 * i + 1) * ky + ty);
  }
  g_array_append_val(to, r);
}
/* a list of flat lists */
static void add_rings(GArray *to, JsonArray *lists, double k, double tx, double ty, double ky) {
  for (guint i = 0; i < len(lists); i++) add_ring(to, json_array_get_array_element(lists, i), k, tx, ty, ky);
}

static Shape shape_new(const char *place) {
  Shape s = { rings_new(), 0, 0, 0, g_strdup(place), NULL, { -1, -1, -1 } };
  return s;
}

MapCache *map_cache_new(Engine *e) {
  MapCache *c = g_new0(MapCache, 1);
  c->e = e;
  return c;
}
void map_cache_free(MapCache *c) {
  if (!c) return;
  g_free(c->border_key);
  if (c->border_shapes) json_node_unref(c->border_shapes);
  g_free(c);
}

typedef struct { double x0, y0, x1, y1; } Box;
static Box box_empty(void) { return (Box){ G_MAXDOUBLE, G_MAXDOUBLE, -G_MAXDOUBLE, -G_MAXDOUBLE }; }
static void box_add(Box *b, const GArray *rings) {
  for (guint k = 0; k < rings->len; k++) {
    const Ring *r = &g_array_index(rings, Ring, k);
    for (int v = 0; v < r->n; v++) {
      b->x0 = MIN(b->x0, r->xy[2 * v]), b->x1 = MAX(b->x1, r->xy[2 * v]);
      b->y0 = MIN(b->y0, r->xy[2 * v + 1]), b->y1 = MAX(b->y1, r->xy[2 * v + 1]);
    }
  }
}

static Map *map_new(void) {
  Map *m = g_new0(Map, 1);
  m->shapes = g_array_new(FALSE, FALSE, sizeof(Shape));
  g_array_set_clear_func(m->shapes, shape_clear);
  m->lines = rings_new();
  m->clips = g_ptr_array_new_with_free_func((GDestroyNotify)g_array_unref);
  m->labels = g_array_new(FALSE, FALSE, sizeof(Label));
  return m;
}

/* the box around the shapes */
static void frame(Map *m) {
  Box b = box_empty();
  for (guint i = 0; i < m->shapes->len; i++) box_add(&b, g_array_index(m->shapes, Shape, i).rings);
  if (b.x1 > b.x0 && b.y1 > b.y0) m->x = b.x0, m->y = b.y0, m->width = b.x1 - b.x0, m->height = b.y1 - b.y0;
}

Map *map_borders(MapCache *c) {
  Map *m = map_new();
  JsonNode *now = engine_json(c->e, "bordersMap", c->border_key ? c->border_key : "");
  if (!now || !JSON_NODE_HOLDS_OBJECT(now)) {
    if (now) json_node_unref(now);
    return m;
  }
  JsonObject *o = json_node_get_object(now);
  if (json_object_has_member(o, "polys")) {
    g_free(c->border_key);
    c->border_key = g_strdup(str(o, "key"));
    if (c->border_shapes) json_node_unref(c->border_shapes);
    c->border_shapes = json_node_ref(now);
  }
  JsonObject *shapes = c->border_shapes ? json_node_get_object(c->border_shapes) : NULL;
  JsonArray *polys = shapes ? arr(shapes, "polys") : NULL, *ids = shapes ? arr(shapes, "ids") : NULL, *colors = arr(o, "colors");
  for (guint i = 0; i < len(polys); i++) {
    Shape s = shape_new("");
    JsonArray *id = json_array_get_array_element(ids, i);
    for (int k = 0; k < 3; k++) s.id[k] = (int)element(id, k);
    add_rings(s.rings, json_array_get_array_element(polys, i), 1, 0, 0, 1);
    const char *hex = i < len(colors) ? json_array_get_string_element(colors, i) : "";
    if (hex && *hex) map_colour(hex, &s.r, &s.g, &s.b);
    else s.r = TILE[0], s.g = TILE[1], s.b = TILE[2];
    g_array_append_val(m->shapes, s);
  }
  add_rings(m->lines, arr(o, "lines"), 1, 0, 0, 1);
  JsonArray *labels = arr(o, "labels");
  for (guint i = 0; i < len(labels); i++) {
    JsonObject *l = json_array_get_object_element(labels, i);
    Label label = { g_strdup(str(l, "text")), json_object_get_double_member(l, "x"), json_object_get_double_member(l, "y") };
    g_array_append_val(m->labels, label);
  }
  json_node_unref(now);
  frame(m);
  return m;
}

void map_free(Map *m) {
  if (!m) return;
  g_array_unref(m->shapes);
  g_array_unref(m->lines);
  g_ptr_array_unref(m->clips);
  for (guint i = 0; i < m->labels->len; i++) g_free(g_array_index(m->labels, Label, i).text);
  g_array_unref(m->labels);
  g_free(m);
}

/* even-odd */
static int holds(const GArray *rings, double x, double y) {
  int inside = 0;
  for (guint k = 0; k < rings->len; k++) {
    const Ring *r = &g_array_index(rings, Ring, k);
    for (int a = 0, b = r->n - 1; a < r->n; b = a++) {
      double ax = r->xy[2 * a], ay = r->xy[2 * a + 1], bx = r->xy[2 * b], by = r->xy[2 * b + 1];
      if ((ay > y) != (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

const Shape *map_shape_at(const Map *m, double x, double y) {
  for (guint i = m->shapes->len; i-- > 0;) {
    const Shape *s = &g_array_index(m->shapes, Shape, i);
    if (holds(s->rings, x, y) && (!s->within || holds(s->within, x, y))) return s;
  }
  return NULL;
}
