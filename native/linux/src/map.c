#include "map.h"
#include <math.h>
#include <string.h>

struct MapCache {
  Engine *e;
  JsonNode *geometry;      /* EA.geometry(), read once */
  GHashTable *seat_land;   /* place → JsonNode (EA.seatLand) */
  char *border_key;        /* which borders shapes are kept */
  JsonNode *border_shapes; /* the last EA.bordersMap answer that carried them */
};

/* the unfilled land, and how strongly a lead shows: as in the Mac app (MapGeometry.swift) */
static const double TILE[3] = { 0.86, 0.85, 0.83 };

static const char *str(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? json_node_get_string(n) : "";
}
static JsonArray *arr(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_ARRAY(n) ? json_node_get_array(n) : NULL;
}
static JsonObject *obj(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : NULL;
  return n && JSON_NODE_HOLDS_OBJECT(n) ? json_node_get_object(n) : NULL;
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

static void shade(Shape *s, JsonArray *parties, int winner, double margin) {
  if (winner < 0 || winner >= (int)len(parties)) {
    s->r = TILE[0], s->g = TILE[1], s->b = TILE[2];
    return;
  }
  double r, g, b, f = 0.3 + 0.7 * MIN(1, margin / 0.35);
  map_colour(str(json_array_get_object_element(parties, (guint)winner), "color"), &r, &g, &b);
  s->r = TILE[0] + (r - TILE[0]) * f;
  s->g = TILE[1] + (g - TILE[1]) * f;
  s->b = TILE[2] + (b - TILE[2]) * f;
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
  c->seat_land = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, (GDestroyNotify)json_node_unref);
  return c;
}
void map_cache_free(MapCache *c) {
  if (!c) return;
  if (c->geometry) json_node_unref(c->geometry);
  g_hash_table_unref(c->seat_land);
  g_free(c->border_key);
  if (c->border_shapes) json_node_unref(c->border_shapes);
  g_free(c);
}

/* the places far from their country's mainland, drawn in a row under it (France's overseas regions) */
static const char *const AWAY[] = { "FRGP", "FRMQ", "FRGF", "FRRE", "FRYT" };
static int away(const char *id) {
  for (int i = 0; i < (int)G_N_ELEMENTS(AWAY); i++)
    if (!strcmp(id, AWAY[i])) return i;
  return -1;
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
static void move(GArray *rings, double kx, double ky, double tx, double ty) {
  for (guint k = 0; k < rings->len; k++) {
    Ring *r = &g_array_index(rings, Ring, k);
    for (int v = 0; v < r->n; v++) {
      r->xy[2 * v] = (float)(r->xy[2 * v] * kx + tx);
      r->xy[2 * v + 1] = (float)(r->xy[2 * v + 1] * ky + ty);
    }
  }
}

/* each real constituency, placed by longitude and latitude and kept within its place */
static gboolean seats_map(MapCache *c, Map *m, JsonArray *places, JsonArray *parties) {
  typedef struct { guint from, to; GArray *within, *lines; int away; } Part;
  GArray *parts = g_array_new(FALSE, FALSE, sizeof(Part));
  for (guint p = 0; p < len(places); p++) {
    JsonObject *place = json_array_get_object_element(places, p);
    const char *id = str(place, "place");
    JsonNode *land = g_hash_table_lookup(c->seat_land, id);
    if (!land) {
      land = engine_json(c->e, "seatLand", id);
      if (!land) continue;
      g_hash_table_insert(c->seat_land, g_strdup(id), land);
    }
    if (!JSON_NODE_HOLDS_OBJECT(land)) continue;
    JsonObject *o = json_node_get_object(land);
    JsonArray *seats = arr(o, "seats"), *results = arr(place, "results");
    Part part = { m->shapes->len, 0, NULL, rings_new(), away(id) };
    if (arr(o, "within")) {
      part.within = rings_new();
      add_rings(part.within, arr(o, "within"), 1, 0, 0, -1);
      g_ptr_array_add(m->clips, part.within);
    }
    for (guint i = 0; i < len(seats); i++) {
      Shape s = shape_new(id);
      s.within = part.within;
      add_rings(s.rings, json_array_get_array_element(seats, i), 1, 0, 0, -1);
      shade(&s, parties, (int)element(results, 2 * i), element(results, 2 * i + 1));
      g_array_append_val(m->shapes, s);
    }
    add_rings(part.lines, arr(o, "lines"), 1, 0, 0, -1);
    part.to = m->shapes->len;
    g_array_append_val(parts, part);
  }

  /* degrees of longitude are narrower than degrees of latitude: by each part's middle latitude.
   * The mainland shares one, so its places still meet */
  Box main = box_empty();
  for (guint p = 0; p < parts->len; p++) {
    Part *part = &g_array_index(parts, Part, p);
    if (part->away < 0)
      for (guint i = part->from; i < part->to; i++) box_add(&main, g_array_index(m->shapes, Shape, i).rings);
  }
  double squeeze = main.y1 > main.y0 ? cos((main.y0 + main.y1) / 2 * G_PI / 180) : 1;
  main.x0 *= squeeze, main.x1 *= squeeze;
  double side = (main.x1 - main.x0) / G_N_ELEMENTS(AWAY);
  for (guint p = 0; p < parts->len; p++) {
    Part *part = &g_array_index(parts, Part, p);
    double k = 1, tx = 0, ty = 0, kx = squeeze;
    if (part->away >= 0) {
      Box b = box_empty();
      for (guint i = part->from; i < part->to; i++) box_add(&b, g_array_index(m->shapes, Shape, i).rings);
      kx = cos((b.y0 + b.y1) / 2 * G_PI / 180);
      double w = (b.x1 - b.x0) * kx, h = b.y1 - b.y0;
      k = 0.8 * side / MAX(MAX(w, h), 1e-9);
      tx = main.x0 + side * (part->away + 0.5) - k * kx * (b.x0 + b.x1) / 2;
      ty = main.y1 + side / 2 - k * (b.y0 + b.y1) / 2;
    }
    for (guint i = part->from; i < part->to; i++) move(g_array_index(m->shapes, Shape, i).rings, k * kx, k, tx, ty);
    if (part->within) move(part->within, k * kx, k, tx, ty);
    move(part->lines, k * kx, k, tx, ty);
    /* lines run out over the sea as the outlines do: they're white, and lost on the page */
    for (guint i = 0; i < part->lines->len; i++) {
      Ring *r = &g_array_index(part->lines, Ring, i);
      g_array_append_vals(m->lines, r, 1);
      r->xy = NULL;
    }
    g_array_unref(part->lines);
  }
  g_array_unref(parts);
  return m->shapes->len > 0;
}

/* the county map, and on the Expanded map the other places around it */
static void us_map(MapCache *c, Map *m, JsonObject *results, gboolean expanded) {
  JsonArray *parties = arr(results, "parties"), *entities = arr(results, "entities");
  if (!c->geometry) c->geometry = engine_json(c->e, "geometry", NULL);
  if (!c->geometry || !JSON_NODE_HOLDS_OBJECT(c->geometry)) return;
  JsonObject *g = json_node_get_object(c->geometry);
  JsonNode *colours = engine_json(c->e, "countyColors", NULL), *on = engine_json(c->e, "mapPlaces", NULL);
  /* place → its result, and the states on this map */
  GHashTable *by_id = g_hash_table_new(g_str_hash, g_str_equal), *shown = g_hash_table_new(g_str_hash, g_str_equal);
  for (guint i = 0; i < len(entities); i++) {
    JsonObject *e = json_array_get_object_element(entities, i);
    g_hash_table_insert(by_id, (gpointer)str(e, "id"), e);
  }
  JsonArray *places = on && JSON_NODE_HOLDS_ARRAY(on) ? json_node_get_array(on) : NULL;
  for (guint i = 0; i < len(places); i++) {
    JsonArray *pair = json_array_get_array_element(places, i);
    g_hash_table_insert(shown, (gpointer)json_array_get_string_element(pair, 0), (gpointer)json_array_get_string_element(pair, 1));
  }
  JsonObject *ids = obj(g, "fipsToId"), *ak = expanded ? obj(g, "akMove") : NULL, *hi = expanded ? obj(g, "hiMove") : NULL;
  JsonArray *counties = arr(g, "counties"), *col = colours && JSON_NODE_HOLDS_ARRAY(colours) ? json_node_get_array(colours) : NULL;
  for (guint i = 0; i < len(counties); i++) {
    JsonObject *county = json_array_get_object_element(counties, i);
    const char *fips = str(county, "state");
    const char *id = str(ids, fips);
    const char *holder = g_hash_table_lookup(shown, id);
    if (!holder) continue;
    JsonObject *move = !strcmp(fips, "02") ? ak : !strcmp(fips, "15") ? hi : NULL;
    double k = move ? json_object_get_double_member(move, "k") : 1, tx = move ? json_object_get_double_member(move, "tx") : 0, ty = move ? json_object_get_double_member(move, "ty") : 0;
    Shape s = shape_new(holder);
    JsonArray *polys = arr(county, "polys");
    for (guint p = 0; p < len(polys); p++) add_rings(s.rings, json_array_get_array_element(polys, p), k, tx, ty, k);
    shade(&s, parties, (int)element(col, 2 * i), element(col, 2 * i + 1));
    g_array_append_val(m->shapes, s);
  }
  JsonArray *around = expanded ? arr(g, "expanded") : NULL;
  for (guint i = 0; i < len(around); i++) {
    JsonObject *x = json_array_get_object_element(around, i);
    const char *id = str(x, "id");
    JsonObject *e = g_hash_table_lookup(by_id, id);
    if (!g_hash_table_contains(shown, id) || !e) continue;
    int w = (int)json_object_get_int_member(e, "plurality");
    JsonArray *shares = arr(e, "shares");
    double second = 0;
    for (guint j = 0; j < len(shares); j++)
      if ((int)j != w) second = MAX(second, element(shares, j));
    Shape s = shape_new(id);
    add_rings(s.rings, arr(x, "rings"), 1, 0, 0, 1);
    shade(&s, parties, w, w >= 0 ? (element(shares, (guint)w) - second) / 100 : 0);
    g_array_append_val(m->shapes, s);
  }
  if (expanded) {
    add_rings(m->lines, arr(g, "stateLinesNoAK"), 1, 0, 0, 1);
    if (ak) add_rings(m->lines, arr(g, "akLines"), json_object_get_double_member(ak, "k"), json_object_get_double_member(ak, "tx"), json_object_get_double_member(ak, "ty"), json_object_get_double_member(ak, "k"));
    if (hi) add_rings(m->lines, arr(g, "hiLines"), json_object_get_double_member(hi, "k"), json_object_get_double_member(hi, "tx"), json_object_get_double_member(hi, "ty"), json_object_get_double_member(hi, "k"));
  } else {
    add_rings(m->lines, arr(g, "stateLines"), 1, 0, 0, 1);
  }
  g_hash_table_unref(by_id);
  g_hash_table_unref(shown);
  if (colours) json_node_unref(colours);
  if (on) json_node_unref(on);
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

/* regions beyond the US county map: each place's border, by longitude and latitude */
static gboolean world_map(Map *m, JsonArray *places, JsonArray *parties) {
  for (guint i = 0; i < len(places); i++) {
    JsonObject *p = json_array_get_object_element(places, i);
    Shape s = shape_new(str(p, "place"));
    add_rings(s.rings, arr(p, "rings"), 1, 0, 0, -1);
    shade(&s, parties, (int)json_object_get_int_member(p, "winner"), json_object_get_double_member(p, "margin"));
    g_array_append_val(m->shapes, s);
  }
  Box b = box_empty();
  for (guint i = 0; i < m->shapes->len; i++) box_add(&b, g_array_index(m->shapes, Shape, i).rings);
  double south = -b.y1, north = -b.y0;
  /* as wide as it would be at the middle latitude */
  double k = cos(CLAMP((south + north) / 2, -50, 50) * G_PI / 180);
  for (guint i = 0; i < m->shapes->len; i++) {
    GArray *rings = g_array_index(m->shapes, Shape, i).rings;
    move(rings, k, 1, 0, 0);
    /* and their outlines drawn over the fills */
    for (guint r = 0; r < rings->len; r++) {
      Ring *from = &g_array_index(rings, Ring, r);
      Ring copy = { from->n, g_memdup2(from->xy, 2 * from->n * sizeof(float)) };
      g_array_append_val(m->lines, copy);
    }
  }
  return m->shapes->len > 0;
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

Map *map_build(MapCache *c) {
  Map *m = map_new();
  JsonNode *res = engine_json(c->e, "results", NULL), *seats = engine_json(c->e, "seatResults", NULL), *state = engine_json(c->e, "state", NULL);
  if (res && state && JSON_NODE_HOLDS_OBJECT(res) && JSON_NODE_HOLDS_OBJECT(state)) {
    JsonObject *r = json_node_get_object(res), *settings = obj(json_node_get_object(state), "settings");
    JsonNode *x = json_object_get_member(settings, "expanded");
    JsonArray *places = seats && JSON_NODE_HOLDS_ARRAY(seats) ? json_node_get_array(seats) : NULL;
    if (!len(places) || !seats_map(c, m, places, arr(r, "parties"))) {
      JsonNode *world = engine_json(c->e, "worldMap", NULL);
      if (!world || !JSON_NODE_HOLDS_ARRAY(world) || !world_map(m, json_node_get_array(world), arr(r, "parties")))
        us_map(c, m, r, x && json_node_get_boolean(x));
      if (world) json_node_unref(world);
    }
  }
  if (res) json_node_unref(res);
  if (seats) json_node_unref(seats);
  if (state) json_node_unref(state);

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
const char *map_place_at(const Map *m, double x, double y) {
  const Shape *s = map_shape_at(m, x, y);
  return s ? s->place : NULL;
}
