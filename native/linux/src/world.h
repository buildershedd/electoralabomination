/* The results map both windowed Linux fronts draw: flat or a globe, the surrounding land, adding land, picking
 * with the keys, and cities, towns and roads. What's shown comes from the engine (EA.mapWorld); the projection is
 * native/common/geo.h; a front supplies the few drawing calls below. */
#ifndef EA_WORLD_H
#define EA_WORLD_H
#include "engine.h"

G_BEGIN_DECLS
typedef struct {
  /* rings of counts[i] points each in xy; fill (even-odd) and stroke are r, g, b, a or null */
  void (*path)(void *ctx, const double *xy, const int *counts, int rings, int closed, const double *fill, const double *stroke, double width);
  /* only what's inside these shows, until unclip */
  void (*clip)(void *ctx, const double *xy, const int *counts, int rings);
  void (*unclip)(void *ctx);
  void (*circle)(void *ctx, double x, double y, double r, const double *fill, const double *stroke, double width);
  /* bold, small, with an edge so it reads on any colour; centred on (x, y) or starting there */
  void (*text)(void *ctx, const char *text, double x, double y, int centred, const double *ink, const double *edge);
} Painter;

typedef struct World World;
/* the map's tools, as they're set */
typedef struct { gboolean globe, other_land, see_through, adding, selecting, cities, towns, roads; } Tools;

World *world_new(Engine *e);
void world_free(World *w);
Tools *world_tools(World *w);
/* mapView, otherLand and clearMap, from EA.prefs() */
void world_read_prefs(World *w, const char *prefs);
void world_load(World *w);
gboolean world_empty(const World *w);
void world_draw(World *w, const Painter *p, void *ctx, double width, double height, gboolean dark);
/* dragged by (dx, dy) */
void world_drag(World *w, double dx, double dy);
/* by a factor about (x, y); 0 shows the whole map again */
void world_zoom(World *w, double factor, double x, double y);
/* the place clicked, or null; *add: it's land off the map, to be put on it */
const char *world_click(World *w, double x, double y, gboolean *add);
/* picking with the keys: an arrow's direction, and the place it's on */
void world_step(World *w, double dx, double dy);
const char *world_cursor(const World *w);
G_END_DECLS
#endif
