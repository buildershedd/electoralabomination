#include "engine.h"
#include <glib/gstdio.h>
#include <stdlib.h>
#include <jsc/jsc.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>

struct Engine {
  gboolean used; /* this app had been run before */
  JSCContext *ctx;
  JSCValue *ea;
  char *data;  /* …/data */
  char *store; /* ~/.config/electoral-abomination-native */
  char *error;
};

/* a key or path the script names, kept inside its folder */
static char *inside(const char *folder, const char *path) {
  if (strstr(path, "..") || path[0] == '/') return NULL;
  return g_build_filename(folder, path, NULL);
}

static JSCValue *file_value(const char *file) {
  JSCContext *ctx = jsc_context_get_current();
  char *text = NULL;
  gsize len = 0;
  if (!file || !g_file_get_contents(file, &text, &len, NULL)) return jsc_value_new_null(ctx);
  JSCValue *v = jsc_value_new_string(ctx, text);
  g_free(text);
  return v;
}

static JSCValue *native_read(const char *path, gpointer p) {
  char *file = inside(((Engine *)p)->data, path);
  JSCValue *v = file_value(file);
  g_free(file);
  return v;
}

/* one file a key, its name made safe */
static char *key_file(Engine *e, const char *key) {
  char *safe = g_strdup(key);
  g_strcanon(safe, G_CSET_a_2_z G_CSET_A_2_Z G_CSET_DIGITS "-_", '_');
  char *file = g_build_filename(e->store, safe, NULL);
  g_free(safe);
  return file;
}

static JSCValue *native_get(const char *key, gpointer p) {
  char *file = key_file(p, key);
  JSCValue *v = file_value(file);
  g_free(file);
  return v;
}

static void native_set(const char *key, JSCValue *value, gpointer p) {
  char *file = key_file(p, key);
  if (jsc_value_is_null(value) || jsc_value_is_undefined(value)) {
    remove(file);
  } else {
    char *text = jsc_value_to_string(value);
    g_file_set_contents(file, text, -1, NULL);
    g_free(text);
  }
  g_free(file);
}

/* Weekly Elections' web requests: curl (else wget, as the updater) writes the answer to a file, which the engine
 * looks for. Addresses and bodies go to the shell as arguments, never as part of the script. */
static JSCValue *native_fetch(const char *url, const char *body, gpointer p) {
  Engine *e = p;
  static unsigned n;
  char *id = g_strdup_printf("%u", ++n);
  char *out = g_strdup_printf("%s/fetch-%s", e->store, id);
  g_unlink(out);
  const char *script = g_find_program_in_path("curl")
    ? "if [ -n \"$3\" ]; then curl -sS --max-time 30 --proto =https -H 'content-type: application/json' --data-raw \"$3\" -o \"$1.part\" \"$2\"; "
      "else curl -sS --max-time 30 --proto =https -o \"$1.part\" \"$2\"; fi; mv \"$1.part\" \"$1\" 2>/dev/null || : > \"$1\""
    : "if [ -n \"$3\" ]; then wget -q --https-only --timeout=30 --content-on-error --header='content-type: application/json' --post-data=\"$3\" -O \"$1.part\" \"$2\"; "
      "else wget -q --https-only --timeout=30 --content-on-error -O \"$1.part\" \"$2\"; fi; mv \"$1.part\" \"$1\" 2>/dev/null || : > \"$1\"";
  char *argv[] = { "/bin/sh", "-c", (char *)script, "sh", out, (char *)url, (char *)body, NULL };
  /* outside the AppImage's libraries */
  char **env = g_environ_unsetenv(g_get_environ(), "LD_LIBRARY_PATH");
  if (!g_spawn_async(NULL, argv, env, G_SPAWN_DEFAULT, NULL, NULL, NULL, NULL)) g_file_set_contents(out, "", -1, NULL);
  g_strfreev(env);
  JSCValue *r = jsc_value_new_string(e->ctx, id);
  g_free(out);
  g_free(id);
  return r;
}

static JSCValue *native_fetched(const char *id, gpointer p) {
  Engine *e = p;
  char *out = g_strdup_printf("%s/fetch-%u", e->store, (unsigned)strtoul(id, NULL, 10)), *text = NULL;
  JSCValue *r = g_file_get_contents(out, &text, NULL, NULL) ? jsc_value_new_string(e->ctx, text) : jsc_value_new_null(e->ctx);
  if (text) g_unlink(out);
  g_free(text);
  g_free(out);
  return r;
}

static void native_log(const char *msg, gpointer p) {
  (void)p;
  g_debug("engine: %s", msg);
}

static gboolean caught(Engine *e) {
  JSCException *x = jsc_context_get_exception(e->ctx);
  if (!x) return FALSE;
  g_free(e->error);
  e->error = g_strdup(jsc_exception_get_message(x));
  g_debug("engine error: %s", e->error);
  jsc_context_clear_exception(e->ctx);
  return TRUE;
}

static void add(Engine *e, JSCValue *to, const char *name, GCallback f, GType ret, GType a, GType b) {
  JSCValue *fn = b ? jsc_value_new_function(e->ctx, name, f, e, NULL, ret, 2, a, b) : jsc_value_new_function(e->ctx, name, f, e, NULL, ret, 1, a);
  jsc_value_object_set_property(to, name, fn);
  g_object_unref(fn);
}

#define INTRO_MARK "intro-seen"
int engine_intro_due(Engine *e) {
  char *mark = g_build_filename(e->store, INTRO_MARK, NULL), *seen = NULL;
  g_file_get_contents(mark, &seen, NULL, NULL);
  g_free(mark);
  JsonNode *info = engine_json(e, "intro", NULL);
  int due = info && JSON_NODE_HOLDS_OBJECT(info) && g_strcmp0(seen, json_object_get_string_member(json_node_get_object(info), "version")) ? (e->used ? 2 : 1) : 0;
  if (info) json_node_unref(info);
  g_free(seen);
  return due;
}
void engine_intro_seen(Engine *e) {
  JsonNode *info = engine_json(e, "intro", NULL);
  if (info && JSON_NODE_HOLDS_OBJECT(info)) {
    char *mark = g_build_filename(e->store, INTRO_MARK, NULL);
    g_file_set_contents(mark, json_object_get_string_member(json_node_get_object(info), "version"), -1, NULL);
    g_free(mark);
  }
  if (info) json_node_unref(info);
}

Engine *engine_new(const char *data, const char *lang) {
  Engine *e = g_new0(Engine, 1);
  e->data = g_build_filename(data, "data", NULL);
  e->store = g_build_filename(g_get_user_config_dir(), "electoral-abomination-native", NULL);
  g_mkdir_with_parents(e->store, 0700);
  /* anything kept from before, read before this run keeps anything of its own */
  GDir *dir = g_dir_open(e->store, 0, NULL);
  const char *name;
  while (dir && (name = g_dir_read_name(dir))) e->used |= strcmp(name, INTRO_MARK) != 0;
  if (dir) g_dir_close(dir);
  e->ctx = jsc_context_new();

  JSCValue *native = jsc_value_new_object(e->ctx, NULL, NULL);
  add(e, native, "read", G_CALLBACK(native_read), JSC_TYPE_VALUE, G_TYPE_STRING, 0);
  add(e, native, "get", G_CALLBACK(native_get), JSC_TYPE_VALUE, G_TYPE_STRING, 0);
  add(e, native, "set", G_CALLBACK(native_set), G_TYPE_NONE, G_TYPE_STRING, JSC_TYPE_VALUE);
  add(e, native, "log", G_CALLBACK(native_log), G_TYPE_NONE, G_TYPE_STRING, 0);
  add(e, native, "fetch", G_CALLBACK(native_fetch), JSC_TYPE_VALUE, G_TYPE_STRING, G_TYPE_STRING);
  add(e, native, "fetched", G_CALLBACK(native_fetched), JSC_TYPE_VALUE, G_TYPE_STRING, 0);
  jsc_context_set_value(e->ctx, "__native", native);
  g_object_unref(native);

  char *script_file = g_build_filename(data, "core.js", NULL), *script = NULL;
  gsize len = 0;
  GError *err = NULL;
  if (!g_file_get_contents(script_file, &script, &len, &err)) {
    g_printerr("electoral-abomination: %s\n", err->message);
    g_clear_error(&err);
    g_free(script_file);
    engine_free(e);
    return NULL;
  }
  JSCValue *r = jsc_context_evaluate_with_source_uri(e->ctx, script, (gssize)len, "core.js", 1);
  g_clear_object(&r);
  g_free(script);
  g_free(script_file);
  if (!caught(e)) e->ea = jsc_context_get_value(e->ctx, "EA");
  if (!e->ea || !jsc_value_is_object(e->ea)) {
    g_printerr("electoral-abomination: the engine didn't start: %s\n", e->error ? e->error : "no EA");
    g_clear_object(&e->ea);
    engine_free(e);
    return NULL;
  }

  g_free(engine_call(e, "initNative", lang, NULL));
  /* the scenario as it was left */
  char *saved = g_build_filename(e->store, "scenario.json", NULL), *json = NULL;
  if (g_file_get_contents(saved, &json, NULL, NULL)) g_free(engine_call(e, "loadScenario", json, NULL));
  g_free(json);
  g_free(saved);
  return e;
}

void engine_free(Engine *e) {
  if (!e) return;
  if (e->ea) {
    char *s = engine_call(e, "scenario", NULL);
    if (*s) {
      char *saved = g_build_filename(e->store, "scenario.json", NULL);
      g_file_set_contents(saved, s, -1, NULL);
      g_free(saved);
    }
    g_free(s);
    g_object_unref(e->ea);
  }
  g_clear_object(&e->ctx);
  g_free(e->data);
  g_free(e->store);
  g_free(e->error);
  g_free(e);
}

char *engine_call(Engine *e, const char *name, ...) {
  JSCValue *args[8];
  guint n = 0;
  va_list ap;
  va_start(ap, name);
  for (const char *a; n < G_N_ELEMENTS(args) && (a = va_arg(ap, const char *));) args[n++] = jsc_value_new_string(e->ctx, a);
  va_end(ap);
  g_clear_pointer(&e->error, g_free);
  JSCValue *r = jsc_value_object_invoke_methodv(e->ea, name, n, args);
  char *out = NULL;
  if (!caught(e) && r && (jsc_value_is_string(r) || jsc_value_is_number(r) || jsc_value_is_boolean(r))) out = jsc_value_to_string(r);
  g_clear_object(&r);
  for (guint i = 0; i < n; i++) g_object_unref(args[i]);
  return out ? out : g_strdup("");
}

char *engine_format(Engine *e, const char *name, double value, int digits) {
  JSCValue *args[2] = { jsc_value_new_number(e->ctx, value), jsc_value_new_number(e->ctx, digits) };
  JSCValue *r = jsc_value_object_invoke_methodv(e->ea, name, 2, args);
  char *out = NULL;
  if (!caught(e) && r && jsc_value_is_string(r)) out = jsc_value_to_string(r);
  g_clear_object(&r);
  g_object_unref(args[0]);
  g_object_unref(args[1]);
  return out ? out : g_strdup("");
}

JsonNode *engine_json(Engine *e, const char *name, const char *arg) {
  char *s = arg ? engine_call(e, name, arg, NULL) : engine_call(e, name, NULL);
  JsonNode *node = *s ? json_from_string(s, NULL) : NULL;
  g_free(s);
  return node;
}

static void send(Engine *e, const char *type, JsonNode *value) {
  JsonObject *o = json_object_new();
  json_object_set_string_member(o, "type", type);
  json_object_set_member(o, "value", value);
  JsonNode *node = json_node_init_object(json_node_alloc(), o);
  json_object_unref(o);
  char *s = json_to_string(node, FALSE);
  g_free(engine_call(e, "act", s, NULL));
  g_free(s);
  json_node_unref(node);
}

void engine_act(Engine *e, const char *type, const char *value) {
  send(e, type, value ? json_node_init_string(json_node_alloc(), value) : json_node_init_null(json_node_alloc()));
}
void engine_act_number(Engine *e, const char *type, double value) { send(e, type, json_node_init_double(json_node_alloc(), value)); }
void engine_act_bool(Engine *e, const char *type, gboolean value) { send(e, type, json_node_init_boolean(json_node_alloc(), value)); }
const char *engine_error(Engine *e) { return e->error; }

static gboolean has_core(const char *dir) {
  char *f = g_build_filename(dir, "core.js", NULL);
  gboolean yes = g_file_test(f, G_FILE_TEST_EXISTS);
  g_free(f);
  return yes;
}

char *engine_find_data(void) {
  const char *env = g_getenv("EA_DATA");
  if (env) return g_strdup(env);
  char *exe = g_file_read_link("/proc/self/exe", NULL);
  if (exe) {
    char *bin = g_path_get_dirname(exe);
    char *beside = g_build_filename(bin, "resources", NULL);
    char *share = g_build_filename(bin, "..", "share", "electoral-abomination", NULL);
    g_free(exe);
    g_free(bin);
    if (has_core(beside)) {
      g_free(share);
      return beside;
    }
    g_free(beside);
    if (has_core(share)) return share;
    g_free(share);
  }
  return g_strdup("resources");
}

char *engine_system_lang(void) {
  const char *const *names = g_get_language_names();
  char *lang = g_strdup(names[0] && strcmp(names[0], "C") ? names[0] : "en");
  lang[strcspn(lang, "_.@")] = 0;
  return lang;
}

static JsonNode *page_send(Engine *e, const char *type, JsonObject *args, JsonNode *value) {
  JsonObject *a = json_object_new();
  GList *keys = args ? json_object_get_members(args) : NULL;
  for (GList *k = keys; k; k = k->next) json_object_set_member(a, k->data, json_node_copy(json_object_get_member(args, k->data)));
  g_list_free(keys);
  json_object_set_string_member(a, "type", type);
  if (value) json_object_set_member(a, "value", value);
  JsonNode *node = json_node_init_object(json_node_alloc(), a);
  char *json = json_to_string(node, FALSE), *answer = engine_call(e, "pageAct", json, NULL);
  JsonNode *out = *answer ? json_from_string(answer, NULL) : NULL;
  g_free(answer);
  g_free(json);
  json_node_unref(node);
  json_object_unref(a);
  return out;
}
JsonNode *engine_page_act(Engine *e, JsonObject *item, JsonNode *value) {
  JsonObject *args = json_object_has_member(item, "args") ? json_object_get_object_member(item, "args") : NULL;
  return page_send(e, json_object_get_string_member(item, "action"), args, value);
}
JsonNode *engine_page_do(Engine *e, const char *type, JsonNode *value) { return page_send(e, type, NULL, value); }

// ── .elabs files ────────────────────────────────────────────────────────────────
// "ELABS", a version byte, a flags byte (1: the rest is deflate-raw), then a 4-byte little-endian length, that
// much JSON, and the pictures. The web app's src/state/elabs.ts writes them; core.ts reads and writes the body.
const char *engine_open_file(Engine *e, const char *path) { return engine_open_parts(e, path, ""); }

const char *engine_open_parts(Engine *e, const char *path, const char *only) {
  char *raw = NULL;
  gsize n = 0;
  if (!g_file_get_contents(path, &raw, &n, NULL)) return "file.broken";
  if (n < 7 || memcmp(raw, "ELABS", 5)) { g_free(raw); return "file.notElabs"; }
  if ((guchar)raw[5] > 1) { g_free(raw); return "file.newer"; }
  GByteArray *body = g_byte_array_new();
  if (raw[6] & 1) {
    GConverter *z = G_CONVERTER(g_zlib_decompressor_new(G_ZLIB_COMPRESSOR_FORMAT_RAW));
    gsize at = 7;
    guint8 out[65536];
    for (;;) {
      gsize used = 0, made = 0;
      GConverterResult r = g_converter_convert(z, raw + at, n - at, out, sizeof out, G_CONVERTER_INPUT_AT_END, &used, &made, NULL);
      if (r == G_CONVERTER_ERROR) break;
      at += used;
      g_byte_array_append(body, out, made);
      /* (pictures are a few MB at most: far past that is no scenario) */
      if (r == G_CONVERTER_FINISHED || body->len > 256 * 1024 * 1024) break;
    }
    g_object_unref(z);
  } else g_byte_array_append(body, (const guint8 *)raw + 7, n - 7);
  g_free(raw);
  char *b64 = g_base64_encode(body->data ? body->data : (const guchar *)"", body->len);
  g_byte_array_unref(body);
  char *why = engine_call(e, "openElabs", b64, only, NULL);
  g_free(b64);
  const char *key = !strcmp(why, "") && !e->error ? NULL : !strcmp(why, "file.notElabs") ? "file.notElabs" : !strcmp(why, "file.noParts") ? "file.noParts" : "file.broken";
  g_free(why);
  return key;
}

/* GZlibCompressor or GZlibDecompressor over a whole buffer */
static GByteArray *converted(GConverter *z, const guint8 *data, gsize n) {
  GByteArray *out = g_byte_array_new();
  guint8 chunk[65536];
  gsize at = 0;
  for (;;) {
    gsize used = 0, made = 0;
    GConverterResult r = g_converter_convert(z, data + at, n - at, chunk, sizeof chunk, G_CONVERTER_INPUT_AT_END, &used, &made, NULL);
    if (r == G_CONVERTER_ERROR) { g_byte_array_unref(out); return NULL; }
    at += used;
    g_byte_array_append(out, chunk, made);
    if (r == G_CONVERTER_FINISHED) return out;
  }
}

gboolean engine_save_file(Engine *e, const char *path) {
  char *head = engine_call(e, "elabsHead", NULL);
  gsize len = strlen(head);
  if (!len) { g_free(head); return FALSE; }
  GByteArray *body = g_byte_array_new();
  guint8 four[4] = { len & 255, len >> 8 & 255, len >> 16 & 255, len >> 24 & 255 };
  g_byte_array_append(body, four, 4);
  g_byte_array_append(body, (const guint8 *)head, len);
  g_free(head);
  GConverter *z = G_CONVERTER(g_zlib_compressor_new(G_ZLIB_COMPRESSOR_FORMAT_RAW, 9));
  GByteArray *packed = converted(z, body->data, body->len);
  g_object_unref(z);
  g_byte_array_unref(body);
  if (!packed) return FALSE;
  g_byte_array_prepend(packed, (const guint8 *)"ELABS\001\001", 7);
  gboolean ok = g_file_set_contents(path, (const char *)packed->data, packed->len, NULL);
  g_byte_array_unref(packed);
  return ok;
}

char *engine_file_name(void) {
  GDateTime *now = g_date_time_new_now_local();
  char *name = g_date_time_format(now, "elabs %Y-%m-%d %H%M.elabs");
  g_date_time_unref(now);
  return name;
}
