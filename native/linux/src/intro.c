#include "intro.h"
#include <fontconfig/fontconfig.h>
#include <gst/app/gstappsink.h>
#include <gst/gst.h>
#include <gst/video/video.h>
#include <json-glib/json-glib.h>
#include <math.h>
#include <pango/pangocairo.h>
#include <string.h>

#define W 1920
#define H 1080
typedef struct { double from, to; char *text; } Line;
typedef struct { GstElement *bin, *sink; } Film;
struct Intro {
  Film trailer, rename;
  gboolean in_rename, held, over, muted;
  double seam, at;
  Line *lines;
  guint count;
  gboolean rtl;
  GHashTable *words;
  PangoContext *type; /* a font map of its own, made after the film's font was added */
  cairo_surface_t *picture;
};

static Film film_open(const char *data, const char *name) {
  Film f = { 0 };
  char *path = g_build_filename(data, "intro", name, NULL);
  if (g_file_test(path, G_FILE_TEST_EXISTS)) {
    char *uri = g_filename_to_uri(path, NULL, NULL);
    f.bin = gst_element_factory_make("playbin", NULL);
    f.sink = gst_element_factory_make("appsink", NULL);
    if (f.bin && f.sink) {
      GstCaps *caps = gst_caps_new_simple("video/x-raw", "format", G_TYPE_STRING, G_BYTE_ORDER == G_LITTLE_ENDIAN ? "BGRx" : "xRGB", NULL);
      g_object_set(f.sink, "caps", caps, "max-buffers", 2, "drop", TRUE, "sync", TRUE, NULL);
      gst_caps_unref(caps);
      g_object_set(f.bin, "uri", uri, "video-sink", f.sink, NULL);
      /* a computer with no sound to give still plays the pictures */
      GstElement *out = gst_element_factory_make("autoaudiosink", NULL);
      if (!out || gst_element_set_state(out, GST_STATE_READY) == GST_STATE_CHANGE_FAILURE) {
        if (out) { gst_element_set_state(out, GST_STATE_NULL); gst_object_unref(out); }
        out = gst_element_factory_make("fakesink", NULL);
        if (out) g_object_set(out, "sync", TRUE, NULL);
      } else gst_element_set_state(out, GST_STATE_NULL);
      if (out) g_object_set(f.bin, "audio-sink", out, NULL);
    } else {
      g_clear_pointer(&f.bin, gst_object_unref);
      f.sink = NULL;
    }
    g_free(uri);
  }
  g_free(path);
  return f;
}
/* prerolled and held at a time: false if it can't be decoded */
static gboolean film_ready(Film *f, double at) {
  if (!f->bin) return FALSE;
  gst_element_set_state(f->bin, GST_STATE_PAUSED);
  if (gst_element_get_state(f->bin, NULL, NULL, 8 * GST_SECOND) != GST_STATE_CHANGE_SUCCESS) return FALSE;
  if (at > 0) {
    gst_element_seek_simple(f->bin, GST_FORMAT_TIME, GST_SEEK_FLAG_FLUSH | GST_SEEK_FLAG_ACCURATE, (gint64)(at * GST_SECOND));
    gst_element_get_state(f->bin, NULL, NULL, 8 * GST_SECOND);
  }
  return TRUE;
}
static void film_close(Film *f) {
  if (!f->bin) return;
  gst_element_set_state(f->bin, GST_STATE_NULL);
  gst_object_unref(f->bin);
  f->bin = f->sink = NULL;
}

/* ── the words, on the app's own headline plate ── */
static double out_expo(double k) { return k >= 1 ? 1 : 1 - pow(2, -10 * k); }
static void plate(Intro *i, cairo_t *cr, const Line *l, double t) {
  double in = out_expo(CLAMP((t - l->from) / 0.55, 0, 1)), out = pow(CLAMP((t - l->to) / 0.35, 0, 1), 3);
  if (t < l->from || out > 0.94) return;
  PangoLayout *text = pango_layout_new(i->type);
  char *caps = g_utf8_strup(l->text, -1);
  PangoFontDescription *font = pango_font_description_from_string("Oswald,Noto Sans CJK SC,Sans Bold");
  pango_font_description_set_absolute_size(font, 82 * PANGO_SCALE);
  pango_layout_set_font_description(text, font);
  pango_layout_set_text(text, caps, -1);
  int tw, th;
  pango_layout_get_pixel_size(text, &tw, &th);
  const double slant = 34, height = 118, top = H - 184 - height, width = tw + 138;
  const double x = i->rtl ? W - 110 - width - out * 60 + (1 - in) * 40 : 110 + out * 60 - (1 - in) * 40;
  const double left = out * width, right = in * width;
  cairo_save(cr);
  cairo_move_to(cr, x + left + slant, top);
  cairo_line_to(cr, x + right, top);
  cairo_line_to(cr, x + right - slant, top + height);
  cairo_line_to(cr, x + left, top + height);
  cairo_close_path(cr);
  cairo_clip(cr);
  cairo_set_source_rgb(cr, 1, 1, 1);
  cairo_paint(cr);
  cairo_set_source_rgb(cr, 0x1b / 255.0, 0, 0x35 / 255.0);
  double rise = 1 - CLAMP((t - l->from - 0.1) / 0.4, 0, 1);
  cairo_move_to(cr, x + 64, top + (height - th) / 2.0 + rise * rise * rise * 96);
  pango_cairo_show_layout(cr, text);
  cairo_pattern_t *bar = cairo_pattern_create_linear(x, 0, x + width, 0);
  cairo_pattern_add_color_stop_rgb(bar, 0, 0x2f / 255.0, 0x46 / 255.0, 1);
  cairo_pattern_add_color_stop_rgb(bar, 0.5, 0x9a / 255.0, 0x2a / 255.0, 0xd4 / 255.0);
  cairo_pattern_add_color_stop_rgb(bar, 1, 0xe1 / 255.0, 0x06 / 255.0, 0);
  cairo_set_source(cr, bar);
  cairo_rectangle(cr, x, top + height - 10, width, 10);
  cairo_fill(cr);
  cairo_pattern_destroy(bar);
  cairo_restore(cr);
  pango_font_description_free(font);
  g_object_unref(text);
  g_free(caps);
}

static gboolean take(Intro *i, GstSample *sample, double *at) {
  GstBuffer *buf = gst_sample_get_buffer(sample);
  GstVideoInfo info;
  GstVideoFrame frame;
  if (!gst_video_info_from_caps(&info, gst_sample_get_caps(sample)) || !gst_video_frame_map(&frame, &info, buf, GST_MAP_READ)) return FALSE;
  if (!i->picture) i->picture = cairo_image_surface_create(CAIRO_FORMAT_RGB24, W, H);
  cairo_surface_t *src = cairo_image_surface_create_for_data(GST_VIDEO_FRAME_PLANE_DATA(&frame, 0), CAIRO_FORMAT_RGB24, GST_VIDEO_FRAME_WIDTH(&frame), GST_VIDEO_FRAME_HEIGHT(&frame), GST_VIDEO_FRAME_PLANE_STRIDE(&frame, 0));
  cairo_t *cr = cairo_create(i->picture);
  cairo_set_source_surface(cr, src, 0, 0);
  cairo_paint(cr);
  *at = GST_BUFFER_PTS_IS_VALID(buf) ? (double)GST_BUFFER_PTS(buf) / GST_SECOND : *at;
  if (!i->in_rename && !i->held)
    for (guint n = 0; n < i->count; n++) plate(i, cr, &i->lines[n], *at);
  cairo_destroy(cr);
  cairo_surface_destroy(src);
  gst_video_frame_unmap(&frame);
  return TRUE;
}

Intro *intro_new(const char *data, const char *info, gboolean updated, gboolean held) {
  if (!gst_is_initialized() && !gst_init_check(NULL, NULL, NULL)) return NULL;
  JsonNode *root = info ? json_from_string(info, NULL) : NULL;
  if (!root || !JSON_NODE_HOLDS_OBJECT(root)) return NULL;
  JsonObject *o = json_node_get_object(root);
  Intro *i = g_new0(Intro, 1);
  i->seam = json_object_get_double_member(o, "seam");
  i->rtl = json_object_get_boolean_member(o, "rtl");
  i->held = held;
  i->words = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_free);
  const char *keys[] = { "skip", "sound", "play", "watch" };
  for (int k = 0; k < 4; k++) g_hash_table_insert(i->words, g_strdup(keys[k]), g_strdup(json_object_get_string_member(o, keys[k])));
  JsonArray *lines = json_object_get_array_member(o, "lines");
  i->count = json_array_get_length(lines);
  i->lines = g_new0(Line, i->count);
  for (guint n = 0; n < i->count; n++) {
    JsonObject *l = json_array_get_object_element(lines, n);
    i->lines[n] = (Line){ json_object_get_double_member(l, "from"), json_object_get_double_member(l, "to"), g_strdup(json_object_get_string_member(l, "text")) };
  }
  json_node_unref(root);
  char *font = g_build_filename(data, "intro", "Oswald-Bold.ttf", NULL);
  FcConfigAppFontAddFile(NULL, (const FcChar8 *)font);
  g_free(font);
  PangoFontMap *fonts = pango_cairo_font_map_new_for_font_type(CAIRO_FONT_TYPE_FT);
  i->type = pango_font_map_create_context(fonts ? fonts : pango_cairo_font_map_get_default());
  g_clear_object(&fonts);

  i->in_rename = updated && !held;
  if (i->in_rename) i->rename = film_open(data, "rename.webm");
  i->trailer = film_open(data, "trailer.webm");
  if (i->in_rename && !film_ready(&i->rename, 0)) i->in_rename = FALSE;
  if (!film_ready(&i->trailer, updated ? i->seam : held ? i->seam : 0)) {
    intro_free(i);
    return NULL;
  }
  if (held) {
    GstSample *s = gst_app_sink_try_pull_preroll(GST_APP_SINK(i->trailer.sink), 2 * GST_SECOND);
    if (s) {
      double at = 0;
      take(i, s, &at);
      gst_sample_unref(s);
    }
  } else gst_element_set_state((i->in_rename ? i->rename : i->trailer).bin, GST_STATE_PLAYING);
  return i;
}
void intro_play(Intro *i) {
  if (!i->held) return;
  i->held = FALSE;
  gst_element_seek_simple(i->trailer.bin, GST_FORMAT_TIME, GST_SEEK_FLAG_FLUSH | GST_SEEK_FLAG_ACCURATE, 0);
  gst_element_set_state(i->trailer.bin, GST_STATE_PLAYING);
}
gboolean intro_held(Intro *i) { return i->held; }

gboolean intro_step(Intro *i) {
  if (i->over || i->held) return FALSE;
  Film *f = i->in_rename ? &i->rename : &i->trailer;
  gboolean drawn = FALSE, ended = FALSE;
  GstBus *bus = gst_element_get_bus(f->bin);
  GstMessage *m = gst_bus_pop_filtered(bus, GST_MESSAGE_ERROR);
  if (m) { ended = TRUE; gst_message_unref(m); }
  gst_object_unref(bus);
  GstSample *s = gst_app_sink_try_pull_sample(GST_APP_SINK(f->sink), 0);
  if (s) {
    drawn = take(i, s, &i->at);
    gst_sample_unref(s);
  } else if (gst_app_sink_is_eos(GST_APP_SINK(f->sink))) ended = TRUE;
  if (ended && i->in_rename) {
    film_close(&i->rename);
    i->in_rename = FALSE;
    gst_element_set_state(i->trailer.bin, GST_STATE_PLAYING);
  } else if (ended) i->over = TRUE;
  return drawn;
}
cairo_surface_t *intro_picture(Intro *i) { return i->picture; }
gboolean intro_over(Intro *i) { return i->over; }
void intro_mute(Intro *i, gboolean muted) {
  i->muted = muted;
  if (i->trailer.bin) g_object_set(i->trailer.bin, "mute", muted, NULL);
  if (i->rename.bin) g_object_set(i->rename.bin, "mute", muted, NULL);
}
gboolean intro_muted(Intro *i) { return i->muted; }
const char *intro_word(Intro *i, const char *key) { return g_hash_table_lookup(i->words, key); }
void intro_free(Intro *i) {
  if (!i) return;
  film_close(&i->trailer);
  film_close(&i->rename);
  for (guint n = 0; n < i->count; n++) g_free(i->lines[n].text);
  g_free(i->lines);
  g_hash_table_destroy(i->words);
  g_clear_object(&i->type);
  if (i->picture) cairo_surface_destroy(i->picture);
  g_free(i);
}
