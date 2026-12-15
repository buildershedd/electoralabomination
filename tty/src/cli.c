#include "cli.h"
#include "sim.h"
#include "states.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

void cmd_help(void) {
  fputs(
    "Electoral Abomination, terminal edition\n"
    "\n"
    "  ea                 the Terminal theme, full screen, when stdout is a terminal\n"
    "  ea tui             the same\n"
    "  ea run [options]   print one election and exit\n"
    "  ea check           apportionment and 2024 checks\n"
    "  ea help\n"
    "\n"
    "run options:\n"
    "  --chamber president|house|senate\n"
    "  --system  wta|fptp|pr|mmp|parallel\n"
    "  --formula dhondt|sainte-lague|hare     (pr only)\n"
    "  --size N                               House size (electors follow it)\n"
    "  --swing D=+3,R=-1,O=+0.5               points, from -50 to +50\n"
    "  --threshold N                          list threshold, percent\n"
    "  --mene / --no-mene                     Maine and Nebraska by district\n"
    "  --expanded                             add the expanded places\n"
    "  --json\n"
    "\n"
    "There are no precincts here. A place's seats follow its statewide vote.\n"
    "Winner-take-all, first past the post, MMP and parallel all give the\n"
    "place's seats to whoever is ahead. Proportional representation splits\n"
    "them. Maine and Nebraska split electors only at their real counts (4 and 5).\n",
    stdout);
}

static int clamp_swing(double v) {
  if (v > 50) return 0;
  if (v < -50) return 0;
  return 1;
}

static int parse_swing(Config *c, const char *s, char *err, size_t errn) {
  char buf[128];
  char *tok, *save = NULL;
  snprintf(buf, sizeof buf, "%s", s);
  for (tok = strtok_r(buf, ",", &save); tok; tok = strtok_r(NULL, ",", &save)) {
    char *eq = strchr(tok, '=');
    char *plus = strchr(tok, '+');
    char *id;
    double v;
    int p = -1, i;
    if (!eq && plus) eq = plus;
    if (!eq || eq == tok) {
      snprintf(err, errn, "swing needs ID=+N, got %s", tok);
      return -1;
    }
    *eq = 0;
    id = tok;
    while (*id == ' ') id++;
    v = strtod(eq + 1, NULL);
    if (!clamp_swing(v)) {
      snprintf(err, errn, "swing %s is outside -50 to +50", id);
      return -1;
    }
    for (i = 0; i < EA_PARTIES; i++)
      if (strcasecmp(id, PARTY_ID[i]) == 0 || strcasecmp(id, PARTY_SHORT[i]) == 0) p = i;
    if (p < 0) {
      snprintf(err, errn, "unknown party %s (D, R, O)", id);
      return -1;
    }
    c->swing[p] = v;
  }
  return 0;
}

static int cmp_row(const void *a, const void *b) {
  const PlaceResult *x = a, *y = b;
  return strcmp(PLACES[x->index].id, PLACES[y->index].id);
}

static void print_text(const Config *c, Result *r) {
  int i, k;
  printf("%s  %s", chamber_name(c->chamber), system_name(c->system));
  if (c->system == SYS_PR) printf("  %s", formula_name(c->formula));
  if (c->chamber == CH_PRES && c->mene) printf("  Maine & Nebraska split");
  if (c->expanded) printf("  expanded");
  printf("\n");
  printf("Popular (population-weighted):");
  for (k = 0; k < EA_PARTIES; k++) printf("  %s %5.1f", PARTY_SHORT[k], r->votes[k]);
  printf("\nSeats:");
  for (k = 0; k < EA_PARTIES; k++) printf("  %s %d", PARTY_SHORT[k], r->seats[k]);
  printf("   total %d, %d needed", r->total, r->majority);
  if (r->winner >= 0) printf("   %s wins", PARTY_NAME[r->winner]);
  else printf("   no majority, %s ahead", PARTY_SHORT[r->leader]);
  printf("\n\n");
  printf("%-4s %-28s %6s %6s %6s %6s  %s\n", "ID", "Place", "Dem", "GOP", "Oth", "Seats", "Won");
  qsort(r->rows, (size_t)r->nrows, sizeof(PlaceResult), cmp_row);
  for (i = 0; i < r->nrows; i++) {
    const Place *p = &PLACES[r->rows[i].index];
    char won[32] = "";
    int any = 0;
    printf("%-4s %-28s %6.1f %6.1f %6.1f %6d  ", p->id, p->name, r->rows[i].share[0], r->rows[i].share[1], r->rows[i].share[2], r->rows[i].total);
    for (k = 0; k < EA_PARTIES; k++) {
      if (!r->rows[i].seats[k]) continue;
      printf("%s%s %d", any ? " " : "", PARTY_SHORT[k], r->rows[i].seats[k]);
      any = 1;
    }
    if (!any) printf("%s", won);
    printf("\n");
  }
}

static void print_json(const Config *c, const Result *r) {
  int i, k;
  printf("{\"chamber\":\"%s\",\"system\":\"%s\",\"total\":%d,\"majority\":%d,", chamber_name(c->chamber), system_name(c->system), r->total, r->majority);
  printf("\"winner\":%s%s%s,\"seats\":{", r->winner < 0 ? "" : "\"", r->winner < 0 ? "null" : PARTY_ID[r->winner], r->winner < 0 ? "" : "\"");
  for (k = 0; k < EA_PARTIES; k++) printf("%s\"%s\":%d", k ? "," : "", PARTY_ID[k], r->seats[k]);
  printf("},\"votes\":{");
  for (k = 0; k < EA_PARTIES; k++) printf("%s\"%s\":%.2f", k ? "," : "", PARTY_ID[k], r->votes[k]);
  printf("},\"places\":[");
  for (i = 0; i < r->nrows; i++) {
    const Place *p = &PLACES[r->rows[i].index];
    printf("%s{\"id\":\"%s\",\"name\":\"%s\",\"share\":{", i ? "," : "", p->id, p->name);
    for (k = 0; k < EA_PARTIES; k++) printf("%s\"%s\":%.2f", k ? "," : "", PARTY_ID[k], r->rows[i].share[k]);
    printf("},\"seats\":{");
    for (k = 0; k < EA_PARTIES; k++) printf("%s\"%s\":%d", k ? "," : "", PARTY_ID[k], r->rows[i].seats[k]);
    printf("}}");
  }
  printf("]}\n");
}

int cmd_run(int argc, char **argv) {
  Config c;
  Result r;
  char err[160];
  int json = 0, i;
  config_default(&c);
  for (i = 0; i < argc; i++) {
    const char *a = argv[i];
    const char *v = i + 1 < argc ? argv[i + 1] : NULL;
    if (!strcmp(a, "--json")) json = 1;
    else if (!strcmp(a, "--expanded")) c.expanded = 1;
    else if (!strcmp(a, "--mene")) c.mene = 1;
    else if (!strcmp(a, "--no-mene")) c.mene = 0;
    else if (!strcmp(a, "--chamber") && v) {
      if (chamber_from(v, &c.chamber) != 0) {
        fprintf(stderr, "unknown chamber %s\n", v);
        return 2;
      }
      i++;
    } else if (!strcmp(a, "--system") && v) {
      if (system_from(v, &c.system) != 0) {
        fprintf(stderr, "unknown system %s\n", v);
        return 2;
      }
      i++;
    } else if (!strcmp(a, "--formula") && v) {
      if (formula_from(v, &c.formula) != 0) {
        fprintf(stderr, "unknown formula %s\n", v);
        return 2;
      }
      i++;
    } else if (!strcmp(a, "--size") && v) {
      c.house_size = atoi(v);
      i++;
    } else if (!strcmp(a, "--threshold") && v) {
      c.threshold = strtod(v, NULL);
      i++;
    } else if (!strcmp(a, "--swing") && v) {
      if (parse_swing(&c, v, err, sizeof err) != 0) {
        fprintf(stderr, "%s\n", err);
        return 2;
      }
      i++;
    } else {
      fprintf(stderr, "unknown option %s\n", a);
      return 2;
    }
  }
  if (c.house_size < 1) {
    fprintf(stderr, "size must be at least 1\n");
    return 2;
  }
  if (simulate(&c, &r, err, sizeof err) != 0) {
    fprintf(stderr, "%s\n", err);
    return 1;
  }
  if (json) print_json(&c, &r);
  else print_text(&c, &r);
  result_free(&r);
  return 0;
}

int cmd_check(void) {
  char err[160];
  if (sim_selfcheck(err, sizeof err) != 0) {
    fprintf(stderr, "check failed: %s\n", err);
    return 1;
  }
  puts("check ok");
  return 0;
}
