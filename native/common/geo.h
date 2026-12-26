/* The results map's geometry, shared by the GTK, Qt and Windows apps: longitude and latitude to the screen and
 * back, flat (Mercator, as the web app's) or as a globe (orthographic), with its panning, zooming and hit tests.
 * Plain C that also compiles as C++; nothing here draws. Screen y grows downward. */
#pragma once
#include <math.h>

#define GEO_PI 3.14159265358979323846
#define GEO_RAD (GEO_PI / 180)

typedef struct {
  int globe;
  double lon, lat; /* what's in the middle */
  double scale;    /* pixels to a radian */
  double x, y;     /* where the middle is on screen */
  double fit;      /* the scale that shows the whole map: zooming stops there */
} GeoView;

static inline double geo_clamp(double v, double lo, double hi) { return v < lo ? lo : v > hi ? hi : v; }
/* into -180 … 180 */
static inline double geo_wrap(double d) { return d - 360 * floor((d + 180) / 360); }
static inline double geo_merc(double lat) { return log(tan(GEO_PI / 4 + geo_clamp(lat, -85, 85) * GEO_RAD / 2)); }
static inline double geo_unmerc(double m) { return (2 * atan(exp(m)) - GEO_PI / 2) / GEO_RAD; }

/* frame: west, south, east, north */
static inline void geo_fit(GeoView *v, const double *frame, double w, double h) {
  double across = frame[2] - frame[0], tall = frame[3] - frame[1];
  v->x = w / 2;
  v->y = h / 2;
  v->lon = geo_wrap((frame[0] + frame[2]) / 2);
  if (v->globe) {
    double span = across > tall * 1.6 ? across : tall * 1.6, side = w < h ? w : h;
    v->lat = (frame[1] + frame[3]) / 2;
    v->scale = (side / 2 - 8) * geo_clamp(140 / (span > 1 ? span : 1), 1, 8);
    v->fit = side / 2 - 8;
  } else {
    double m0 = geo_merc(frame[1]), m1 = geo_merc(frame[3]);
    double a = (w - 24) / (across * GEO_RAD), b = (h - 24) / (m1 - m0);
    v->lat = geo_unmerc((m0 + m1) / 2);
    v->scale = a < b ? a : b;
    v->fit = (w - 24) / (2 * GEO_PI);
    if (v->fit > v->scale) v->fit = v->scale;
  }
  if (v->scale < 1) v->scale = v->fit = 1;
}

/* a point on a globe: 1 when it's on the front side */
static inline int geo_sphere(const GeoView *v, double lon, double lat, double *x, double *y) {
  double l = (lon - v->lon) * GEO_RAD, p = lat * GEO_RAD, p0 = v->lat * GEO_RAD;
  double z = sin(p0) * sin(p) + cos(p0) * cos(p) * cos(l);
  *x = cos(p) * sin(l);
  *y = cos(p0) * sin(p) - sin(p0) * cos(p) * cos(l);
  return z >= 0;
}

static inline int geo_project(const GeoView *v, double lon, double lat, double *px, double *py) {
  if (v->globe) {
    double x, y;
    int front = geo_sphere(v, lon, lat, &x, &y);
    *px = v->x + v->scale * x;
    *py = v->y - v->scale * y;
    return front;
  }
  *px = v->x + v->scale * geo_wrap(lon - v->lon) * GEO_RAD;
  *py = v->y - v->scale * (geo_merc(lat) - geo_merc(v->lat));
  return 1;
}

/* A ring of n points (lon, lat, …) onto the screen, into out (2n). Returns the points written, 0 when none of it
 * shows. On a globe the points round the back are held at the rim; back: the other side instead, for a
 * see-through globe. */
static inline int geo_ring(const GeoView *v, const double *ll, int n, double *out, int back) {
  int i, shows = 0;
  if (n < 2) return 0;
  if (v->globe) {
    for (i = 0; i < n; i++) {
      double x, y;
      int front = geo_sphere(v, ll[2 * i], ll[2 * i + 1], &x, &y);
      if (front != !!back) shows = 1;
      else {
        double r = sqrt(x * x + y * y);
        if (r > 1e-9) x /= r, y /= r;
      }
      out[2 * i] = v->x + v->scale * x;
      out[2 * i + 1] = v->y - v->scale * y;
    }
    return shows ? n : 0;
  }
  {
    /* each point follows the last, so a ring over the date line stays in one piece */
    double last = geo_wrap(ll[0] - v->lon), lon = ll[0], sum = 0, shift, m0 = geo_merc(v->lat);
    for (i = 0; i < n; i++) {
      last += geo_wrap(ll[2 * i] - lon);
      lon = ll[2 * i];
      out[2 * i] = last;
      sum += last;
      out[2 * i + 1] = v->y - v->scale * (geo_merc(ll[2 * i + 1]) - m0);
    }
    shift = -360 * floor((sum / n + 180) / 360);
    for (i = 0; i < n; i++) out[2 * i] = v->x + v->scale * (out[2 * i] + shift) * GEO_RAD;
  }
  return back ? 0 : n;
}

static inline int geo_unproject(const GeoView *v, double px, double py, double *lon, double *lat) {
  double x = (px - v->x) / v->scale, y = (v->y - py) / v->scale;
  if (v->globe) {
    double rho = sqrt(x * x + y * y), p0 = v->lat * GEO_RAD, c;
    if (rho > 1) return 0;
    if (rho < 1e-9) {
      *lon = v->lon;
      *lat = v->lat;
      return 1;
    }
    c = asin(rho);
    *lat = asin(geo_clamp(cos(c) * sin(p0) + y * sin(c) * cos(p0) / rho, -1, 1)) / GEO_RAD;
    *lon = geo_wrap(v->lon + atan2(x * sin(c), rho * cos(c) * cos(p0) - y * sin(c) * sin(p0)) / GEO_RAD);
    return 1;
  }
  *lon = geo_wrap(v->lon + x / GEO_RAD);
  *lat = geo_unmerc(geo_merc(v->lat) + y);
  return 1;
}

/* dragged by (dx, dy) pixels */
static inline void geo_pan(GeoView *v, double dx, double dy) {
  v->lon = geo_wrap(v->lon - dx / v->scale / GEO_RAD);
  if (v->globe) v->lat = geo_clamp(v->lat + dy / v->scale / GEO_RAD, -89, 89);
  else v->lat = geo_unmerc(geo_clamp(geo_merc(v->lat) + dy / v->scale, geo_merc(-72), geo_merc(80)));
}

/* zoom by factor, keeping what's under (px, py) there on a flat map */
static inline void geo_zoom(GeoView *v, double factor, double px, double py) {
  double lon, lat, to = geo_clamp(v->scale * factor, v->fit, v->fit * 80);
  if (v->globe || !geo_unproject(v, px, py, &lon, &lat)) {
    v->scale = to;
    return;
  }
  v->scale = to;
  {
    double nx, ny;
    geo_project(v, lon, lat, &nx, &ny);
    geo_pan(v, px - nx, py - ny);
  }
}

/* Natural Earth's zoom level, for which cities and roads show */
static inline double geo_level(const GeoView *v) { return log(2 * GEO_PI * v->scale / 256) / log(2); }

/* whether (lon, lat) is inside a ring; a piece is inside when an odd number of its rings are */
static inline int geo_in_ring(const double *ll, int n, double lon, double lat) {
  int i, j, in = 0;
  for (i = 0, j = n - 1; i < n; j = i++) {
    double yi = ll[2 * i + 1], yj = ll[2 * j + 1];
    if ((yi > lat) != (yj > lat)) {
      double a = geo_wrap(ll[2 * i] - lon), b = a + geo_wrap(ll[2 * j] - ll[2 * i]);
      if (a + (lat - yi) / (yj - yi) * (b - a) > 0) in = !in;
    }
  }
  return in;
}

/* Drops points that fall within `room` pixels of the one before, in place: fewer to draw, and no corners too
 * sharp for a join. Returns how many are left. */
static inline int geo_thin(double *xy, int n, double room) {
  int i, k = 1;
  if (n < 2) return n;
  for (i = 1; i < n; i++)
    if (fabs(xy[2 * i] - xy[2 * k - 2]) + fabs(xy[2 * i + 1] - xy[2 * k - 1]) > room) {
      xy[2 * k] = xy[2 * i];
      xy[2 * k + 1] = xy[2 * i + 1];
      k++;
    }
  return k;
}

/* Keyboard picking: of n points (x, y, …), the one next from `from` toward (dx, dy); from < 0 takes the one
 * nearest (cx, cy). Returns `from` when there's none that way. */
static inline int geo_step(const double *xy, int n, int from, double dx, double dy, double cx, double cy) {
  int i, best = from;
  double least = 1e30;
  for (i = 0; i < n; i++) {
    double score;
    if (from < 0) score = hypot(xy[2 * i] - cx, xy[2 * i + 1] - cy);
    else {
      double ax = xy[2 * i] - xy[2 * from], ay = xy[2 * i + 1] - xy[2 * from + 1];
      double along = ax * dx + ay * dy, aside = fabs(ax * dy - ay * dx);
      if (along <= 0.5 || aside > along * 2.5) continue;
      score = along + aside * 2;
    }
    if (score < least) least = score, best = i;
  }
  return best;
}
