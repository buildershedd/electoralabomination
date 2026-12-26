/* The map both windowed fronts paint: coloured shapes and lines in one frame, built from what the engine
 * says (the county map, the Expanded map, or a country's real constituencies). */
#ifndef EA_MAP_H
#define EA_MAP_H
#include "engine.h"

G_BEGIN_DECLS
typedef struct { int n; float *xy; } Ring;
typedef struct {
  GArray *rings;   /* Ring; a polygon and its holes, to be filled even-odd */
  double r, g, b;  /* the fill */
  char *place;     /* the place clicking it opens */
  GArray *within;  /* Ring; only what's inside this shows, or null for all of it. Borrowed from the Map */
  int id[3];       /* the borders editor's map: county, precinct, district unit */
} Shape;
typedef struct { char *text; double x, y; } Label;
typedef struct {
  GArray *shapes;  /* Shape */
  GArray *lines;   /* Ring, open: borders over the fills */
  GPtrArray *clips; /* the GArrays `within` points at */
  GArray *labels;  /* Label; only the borders editor has them */
  double x, y, width, height; /* what the shapes cover */
} Map;

typedef struct MapCache MapCache; /* geometry that doesn't change from run to run */
MapCache *map_cache_new(Engine *e);
void map_cache_free(MapCache *c);
/* the borders editor's map: one shape per county, precinct or district unit, with their names over it.
 * Shape.id says which was hit: county, precinct (-1: the whole county), district unit (-1: none). */
Map *map_borders(MapCache *c);
/* the current run's map (empty where this app can't draw the region yet). Free with map_free. */
Map *map_build(MapCache *c);
void map_free(Map *m);
/* the place at a point of the map's frame, or null */
const char *map_place_at(const Map *m, double x, double y);
/* the shape there, or null */
const Shape *map_shape_at(const Map *m, double x, double y);
/* "#rrggbb" to 0…1; grey if it isn't one */
void map_colour(const char *hex, double *r, double *g, double *b);
G_END_DECLS
#endif
