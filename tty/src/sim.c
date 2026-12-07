#include "sim.h"
#include "states.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

const char *const PARTY_ID[EA_PARTIES] = { "D", "R", "O" };
const char *const PARTY_SHORT[EA_PARTIES] = { "Dem", "GOP", "Oth" };
const char *const PARTY_NAME[EA_PARTIES] = { "Democratic", "Republican", "Other" };

/* 2024 district baselines, so a zero swing reproduces Maine 3–1 and Nebraska 4–1.
   Approximate certified figures, not a precinct file. */
typedef struct {
  const char *id;
  int district;
  double d, r, o;
} DistBase;

static const DistBase DISTS[] = {
  { "ME", 1, 60.0, 38.0, 2.0 },
  { "ME", 2, 44.0, 54.0, 2.0 },
  { "NE", 1, 40.0, 58.0, 2.0 },
  { "NE", 2, 52.0, 46.0, 2.0 },
  { "NE", 3, 24.0, 74.0, 2.0 },
};

const char *chamber_name(Chamber c) {
  return c == CH_HOUSE ? "house" : c == CH_SENATE ? "senate" : "president";
}
const char *system_name(System s) {
  switch (s) {
    case SYS_FPTP: return "fptp";
    case SYS_PR: return "pr";
    case SYS_MMP: return "mmp";
    case SYS_PARALLEL: return "parallel";
    default: return "wta";
  }
}
const char *formula_name(Formula f) {
  return f == FM_SL ? "sainte-lague" : f == FM_HARE ? "hare" : "dhondt";
}

static int eq(const char *a, const char *b) {
  while (*a && *b) {
    char ca = *a >= 'A' && *a <= 'Z' ? (char)(*a + 32) : *a;
    char cb = *b >= 'A' && *b <= 'Z' ? (char)(*b + 32) : *b;
    if (ca != cb) return 0;
    a++;
    b++;
  }
  return *a == 0 && *b == 0;
}

int chamber_from(const char *s, Chamber *out) {
  if (eq(s, "president") || eq(s, "pres")) { *out = CH_PRES; return 0; }
  if (eq(s, "house")) { *out = CH_HOUSE; return 0; }
  if (eq(s, "senate")) { *out = CH_SENATE; return 0; }
  return -1;
}
int system_from(const char *s, System *out) {
  if (eq(s, "wta")) { *out = SYS_WTA; return 0; }
  if (eq(s, "fptp")) { *out = SYS_FPTP; return 0; }
  if (eq(s, "pr")) { *out = SYS_PR; return 0; }
  if (eq(s, "mmp")) { *out = SYS_MMP; return 0; }
  if (eq(s, "parallel")) { *out = SYS_PARALLEL; return 0; }
  return -1;
}
int formula_from(const char *s, Formula *out) {
  if (eq(s, "dhondt") || eq(s, "d'hondt")) { *out = FM_DHONDT; return 0; }
  if (eq(s, "sainte-lague") || eq(s, "sl") || eq(s, "sainte")) { *out = FM_SL; return 0; }
  if (eq(s, "hare")) { *out = FM_HARE; return 0; }
  return -1;
}

void config_default(Config *c) {
  memset(c, 0, sizeof *c);
  c->chamber = CH_PRES;
  c->system = SYS_WTA;
  c->formula = FM_DHONDT;
  c->house_size = 435;
  c->mene = 1;
  c->expanded = 0;
  c->threshold = 0;
}

static int on_map(const Config *c, const Place *p) {
  return p->kind != 2 || c->expanded;
}
static int in_chamber(const Config *c, const Place *p) {
  if (!on_map(c, p)) return 0;
  if (c->chamber != CH_PRES && p->kind == 1) return 0;
  return 1;
}

static void shares_of(const Place *p, const Config *c, double out[EA_PARTIES]) {
  double b[EA_PARTIES];
  double s = 0;
  int i;
  if (p->has_r) {
    b[0] = p->d;
    b[1] = p->r;
    b[2] = p->o;
  } else {
    b[0] = p->lean * 98.0;
    b[1] = (1.0 - p->lean) * 98.0;
    b[2] = 2.0;
  }
  for (i = 0; i < EA_PARTIES; i++) {
    out[i] = b[i] + c->swing[i];
    if (out[i] < 0) out[i] = 0;
    s += out[i];
  }
  if (s <= 0) {
    for (i = 0; i < EA_PARTIES; i++) out[i] = 100.0 / EA_PARTIES;
    return;
  }
  for (i = 0; i < EA_PARTIES; i++) out[i] = out[i] / s * 100.0;
}

static int round_geo(double q) {
  int f = (int)floor(q);
  if (f < 1) return 1;
  return q >= sqrt((double)f * (f + 1)) ? f + 1 : f;
}

/* Huntington–Hill, the method the site uses. Falls back to the priority list. */
static int huntington(const int *pop, int n, int seats, int *out, char *err, size_t errn) {
  double total = 0;
  double lo, hi;
  int iter, i, assigned;
  if (seats < n) {
    snprintf(err, errn, "need at least %d seats, one per place", n);
    return -1;
  }
  for (i = 0; i < n; i++) total += pop[i];
  lo = total / (seats * 4.0);
  hi = (total / seats) * 4.0;
  for (iter = 0; iter < 200; iter++) {
    double mid = (lo + hi) / 2.0;
    int count = 0;
    for (i = 0; i < n; i++) count += round_geo(pop[i] / mid);
    if (count == seats) {
      int sum = 0;
      for (i = 0; i < n; i++) {
        out[i] = round_geo(pop[i] / mid);
        sum += out[i];
      }
      if (sum == seats) return 0;
      break;
    }
    if (count > seats) lo = mid;
    else hi = mid;
  }
  for (i = 0; i < n; i++) out[i] = 1;
  assigned = n;
  while (assigned < seats) {
    int best = 0;
    double bestp = -1;
    for (i = 0; i < n; i++) {
      double p = pop[i] / sqrt((double)out[i] * (out[i] + 1));
      if (p > bestp) {
        bestp = p;
        best = i;
      }
    }
    out[best]++;
    assigned++;
  }
  return 0;
}

static void give_all(int *seats, int nseats, int winner) {
  int i;
  for (i = 0; i < EA_PARTIES; i++) seats[i] = 0;
  if (winner >= 0 && nseats > 0) seats[winner] = nseats;
}

static int leader_of(const double *share) {
  int i, best = 0, tied = 0;
  for (i = 1; i < EA_PARTIES; i++)
    if (share[i] > share[best]) best = i;
  for (i = 0; i < EA_PARTIES; i++)
    if (i != best && fabs(share[i] - share[best]) < 1e-9) tied = 1;
  return tied ? -1 : best;
}

/* List seats. method 0 D'Hondt, 1 Sainte-Laguë, 2 Hare. */
static void allocate(const double *share, int nseats, int method, double threshold, int *out) {
  double vote[EA_PARTIES];
  int ok[EA_PARTIES];
  double total = 0;
  int i, s, live = 0;
  for (i = 0; i < EA_PARTIES; i++) out[i] = 0;
  if (nseats <= 0) return;
  for (i = 0; i < EA_PARTIES; i++) total += share[i];
  if (total <= 0) return;
  for (i = 0; i < EA_PARTIES; i++) {
    ok[i] = share[i] / total * 100.0 + 1e-9 >= threshold;
    vote[i] = ok[i] ? share[i] : 0;
    live += ok[i];
  }
  if (!live) return;
  if (method == 2) {
    double quota, rem[EA_PARTIES];
    int used = 0, left;
    double sumv = 0;
    for (i = 0; i < EA_PARTIES; i++) sumv += vote[i];
    quota = sumv / nseats;
    for (i = 0; i < EA_PARTIES; i++) {
      if (quota <= 0) break;
      out[i] = (int)floor(vote[i] / quota + 1e-12);
      rem[i] = vote[i] / quota - out[i];
      used += out[i];
    }
    left = nseats - used;
    while (left > 0) {
      int best = -1;
      double br = -1;
      for (i = 0; i < EA_PARTIES; i++) {
        if (!ok[i]) continue;
        if (rem[i] > br) {
          br = rem[i];
          best = i;
        }
      }
      if (best < 0) break;
      out[best]++;
      rem[best] = -1;
      left--;
    }
    return;
  }
  for (s = 0; s < nseats; s++) {
    int best = -1;
    double bq = -1;
    for (i = 0; i < EA_PARTIES; i++) {
      double div, q;
      if (!ok[i]) continue;
      div = method == 0 ? out[i] + 1.0 : 2.0 * out[i] + 1.0;
      q = vote[i] / div;
      if (q > bq) {
        bq = q;
        best = i;
      }
    }
    if (best < 0) break;
    out[best]++;
  }
}

static void swing_shares(const double *base, const Config *c, double out[EA_PARTIES]) {
  double s = 0;
  int i;
  for (i = 0; i < EA_PARTIES; i++) {
    out[i] = base[i] + c->swing[i];
    if (out[i] < 0) out[i] = 0;
    s += out[i];
  }
  if (s <= 0) {
    for (i = 0; i < EA_PARTIES; i++) out[i] = 100.0 / EA_PARTIES;
    return;
  }
  for (i = 0; i < EA_PARTIES; i++) out[i] = out[i] / s * 100.0;
}

static int split_mene(const Config *c, const Place *p, int electors, const double *state, int *seats) {
  int nd = 0, i, d;
  if (!c->mene || c->chamber != CH_PRES || c->system != SYS_WTA) return 0;
  if (strcmp(p->id, "ME") == 0) nd = 2;
  else if (strcmp(p->id, "NE") == 0) nd = 3;
  else return 0;
  if (electors != nd + 2) return 0;
  for (i = 0; i < EA_PARTIES; i++) seats[i] = 0;
  {
    int atlarge = leader_of(state);
    if (atlarge >= 0) seats[atlarge] += 2;
  }
  for (d = 1; d <= nd; d++) {
    const DistBase *b = NULL;
    double sh[EA_PARTIES];
    double base[EA_PARTIES];
    int w;
    for (i = 0; i < (int)(sizeof DISTS / sizeof DISTS[0]); i++)
      if (strcmp(DISTS[i].id, p->id) == 0 && DISTS[i].district == d) b = &DISTS[i];
    if (!b) continue;
    base[0] = b->d;
    base[1] = b->r;
    base[2] = b->o;
    swing_shares(base, c, sh);
    w = leader_of(sh);
    if (w >= 0) seats[w] += 1;
  }
  return 1;
}

void result_free(Result *r) {
  free(r->rows);
  r->rows = NULL;
  r->nrows = 0;
}

int simulate(const Config *c, Result *out, char *err, size_t errn) {
  int pop[NPLACES], hs[NPLACES];
  int n = 0, i, units = 0, row = 0, u = 0, pr, k;
  long long wpop = 0;
  double wvote[EA_PARTIES] = { 0, 0, 0 };
  memset(out, 0, sizeof *out);
  err[0] = 0;
  for (i = 0; i < NPLACES; i++) {
    if (!on_map(c, &PLACES[i]) || PLACES[i].kind == 1) continue;
    pop[units++] = PLACES[i].pop;
  }
  if (c->chamber != CH_SENATE && c->house_size < units) {
    snprintf(err, errn, "need at least %d seats, one per place", units);
    return -1;
  }
  if (c->chamber != CH_SENATE && huntington(pop, units, c->house_size, hs, err, errn) != 0) return -1;
  for (i = 0; i < NPLACES; i++)
    if (in_chamber(c, &PLACES[i])) n++;
  out->rows = calloc((size_t)n, sizeof(PlaceResult));
  if (!out->rows) {
    snprintf(err, errn, "out of memory");
    return -1;
  }
  pr = c->system == SYS_PR;
  for (i = 0; i < NPLACES; i++) {
    PlaceResult *rowp;
    int seats_here;
    const Place *p = &PLACES[i];
    if (!in_chamber(c, p)) continue;
    if (c->chamber == CH_SENATE) seats_here = 2;
    else if (c->chamber == CH_HOUSE) seats_here = hs[u++];
    else if (p->kind == 1) seats_here = 3;
    else seats_here = hs[u++] + 2;
    rowp = &out->rows[row++];
    rowp->index = i;
    shares_of(p, c, rowp->share);
    rowp->total = seats_here;
    if (!split_mene(c, p, seats_here, rowp->share, rowp->seats)) {
      if (pr) allocate(rowp->share, seats_here, (int)c->formula, c->threshold, rowp->seats);
      else give_all(rowp->seats, seats_here, leader_of(rowp->share));
    }
    rowp->winner = leader_of(rowp->share);
    for (k = 0; k < EA_PARTIES; k++) {
      out->seats[k] += rowp->seats[k];
      wvote[k] += rowp->share[k] / 100.0 * (double)p->pop;
    }
    wpop += p->pop;
  }
  out->nrows = row;
  out->total = out->seats[0] + out->seats[1] + out->seats[2];
  out->majority = out->total / 2 + 1;
  out->leader = 0;
  for (i = 1; i < EA_PARTIES; i++)
    if (out->seats[i] > out->seats[out->leader]) out->leader = i;
  out->winner = -1;
  for (i = 0; i < EA_PARTIES; i++) {
    out->votes[i] = wpop ? wvote[i] / (double)wpop * 100.0 : 0;
    if (out->seats[i] >= out->majority) out->winner = i;
  }
  return 0;
}

static int seats_of(const Result *r, const char *id, int party) {
  int i;
  for (i = 0; i < r->nrows; i++)
    if (strcmp(PLACES[r->rows[i].index].id, id) == 0) return r->rows[i].seats[party];
  return -1;
}

int sim_selfcheck(char *err, size_t errn) {
  Config c;
  Result r;
  int ca = -1, tx = -1, me = -1, ne = -1, i, units = 0, hs[NPLACES], pop[NPLACES];
  config_default(&c);
  for (i = 0; i < NPLACES; i++) {
    if (PLACES[i].kind != 0) continue;
    pop[units++] = PLACES[i].pop;
  }
  if (units != 50) {
    snprintf(err, errn, "expected 50 states, got %d", units);
    return -1;
  }
  if (huntington(pop, units, 435, hs, err, errn) != 0) return -1;
  {
    int u = 0, sum = 0;
    for (i = 0; i < NPLACES; i++) {
      if (PLACES[i].kind != 0) continue;
      sum += hs[u];
      if (strcmp(PLACES[i].id, "CA") == 0) ca = hs[u];
      if (strcmp(PLACES[i].id, "TX") == 0) tx = hs[u];
      if (strcmp(PLACES[i].id, "ME") == 0) me = hs[u];
      if (strcmp(PLACES[i].id, "NE") == 0) ne = hs[u];
      u++;
    }
    if (sum != 435 || ca != 52 || tx != 38 || me != 2 || ne != 3) {
      snprintf(err, errn, "apportionment CA %d TX %d ME %d NE %d sum %d", ca, tx, me, ne, sum);
      return -1;
    }
  }
  if (simulate(&c, &r, err, errn) != 0) return -1;
  if (r.winner != 1 || r.total != 538 || r.seats[1] < 300 || r.seats[1] > 330) {
    snprintf(err, errn, "president zero swing: winner %d total %d R %d D %d", r.winner, r.total, r.seats[1], r.seats[0]);
    result_free(&r);
    return -1;
  }
  if (seats_of(&r, "ME", 0) != 3 || seats_of(&r, "ME", 1) != 1 || seats_of(&r, "NE", 0) != 1 || seats_of(&r, "NE", 1) != 4) {
    snprintf(err, errn, "ME/NE split D/R ME %d/%d NE %d/%d", seats_of(&r, "ME", 0), seats_of(&r, "ME", 1), seats_of(&r, "NE", 0), seats_of(&r, "NE", 1));
    result_free(&r);
    return -1;
  }
  result_free(&r);
  {
    double share[3] = { 50, 30, 20 };
    int got[3];
    allocate(share, 10, 0, 0, got);
    if (got[0] != 5 || got[1] != 3 || got[2] != 2) {
      snprintf(err, errn, "dhondt %d %d %d", got[0], got[1], got[2]);
      return -1;
    }
  }
  snprintf(err, errn, "ok");
  return 0;
}
