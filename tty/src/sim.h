/* State-level election model shared by the command line and the full-screen TUI.
   No precincts: a place's seats follow its statewide vote. See tty/README.md. */
#ifndef EA_SIM_H
#define EA_SIM_H

#include <stddef.h>

#define EA_PARTIES 3

typedef enum { CH_PRES = 0, CH_HOUSE, CH_SENATE } Chamber;
typedef enum { SYS_WTA = 0, SYS_FPTP, SYS_PR, SYS_MMP, SYS_PARALLEL } System;
typedef enum { FM_DHONDT = 0, FM_SL, FM_HARE } Formula;

typedef struct {
  Chamber chamber;
  System system;
  Formula formula;
  int house_size;
  int mene; /* Maine and Nebraska split their electors, when they have 4 and 5 */
  int expanded;
  double threshold; /* list threshold, percent */
  double swing[EA_PARTIES]; /* points added to D, R and Other */
} Config;

typedef struct {
  int index;
  double share[EA_PARTIES];
  int seats[EA_PARTIES];
  int total;
  int winner; /* party index, or -1 when the top two shares are tied */
} PlaceResult;

typedef struct {
  PlaceResult *rows;
  int nrows;
  int seats[EA_PARTIES];
  int total;
  int majority;
  double votes[EA_PARTIES]; /* population-weighted percent */
  int winner; /* -1 when nobody has a majority */
  int leader; /* most seats, lowest index on a tie */
} Result;

extern const char *const PARTY_ID[EA_PARTIES];
extern const char *const PARTY_SHORT[EA_PARTIES];
extern const char *const PARTY_NAME[EA_PARTIES];

void config_default(Config *c);
/* 0 on success. On failure err is set and *out is left empty. */
int simulate(const Config *c, Result *out, char *err, size_t errn);
void result_free(Result *r);
/* 0 when the built-in checks hold. */
int sim_selfcheck(char *err, size_t errn);

const char *chamber_name(Chamber c);
const char *system_name(System s);
const char *formula_name(Formula f);
int chamber_from(const char *s, Chamber *out);
int system_from(const char *s, System *out);
int formula_from(const char *s, Formula *out);

#endif
