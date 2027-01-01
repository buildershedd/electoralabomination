/* The intro film (public/intro, src/state/intro.ts), played by GStreamer, with its words painted on each picture in
 * the app's language. The GTK and Qt fronts share this: they show intro_picture() and offer Skip and sound. */
#ifndef EA_INTRO_H
#define EA_INTRO_H
#include <cairo.h>
#include <glib.h>

/* the film's picture (public/intro/trailer.webm) */
#define INTRO_W 1024
#define INTRO_H 1280

G_BEGIN_DECLS
typedef struct Intro Intro;

/* data: the app's resources (intro/ and its font). info: EA.intro(). updated: the rename plays first. held: show a
 * still and wait for intro_play (no motion was asked for). Null when the film can't be played here. */
Intro *intro_new(const char *data, const char *info, gboolean updated, gboolean held);
void intro_play(Intro *i);
gboolean intro_held(Intro *i);
/* call often (every 16 ms): TRUE when there's a new picture to show */
gboolean intro_step(Intro *i);
/* 1920 × 1080, or null before the first */
cairo_surface_t *intro_picture(Intro *i);
gboolean intro_over(Intro *i);
void intro_mute(Intro *i, gboolean muted);
gboolean intro_muted(Intro *i);
/* the button names, in the app's language: "skip", "sound", "play", "watch" */
const char *intro_word(Intro *i, const char *key);
void intro_free(Intro *i);
G_END_DECLS
#endif
