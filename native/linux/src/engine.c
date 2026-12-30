#include "engine.h"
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
// much JSON, and the pictures (which these apps don't show). The web app's src/state/elabs.ts writes them.
const char *engine_open_file(Engine *e, const char *path) {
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
  const char *why = "file.broken";
  if (body->len >= 4) {
    const guint8 *b = body->data;
    guint32 len = b[0] | b[1] << 8 | b[2] << 16 | (guint32)b[3] << 24;
    if (len <= body->len - 4) {
      JsonParser *parser = json_parser_new();
      if (json_parser_load_from_data(parser, (const char *)b + 4, len, NULL) && JSON_NODE_HOLDS_OBJECT(json_parser_get_root(parser))) {
        JsonObject *head = json_node_get_object(json_parser_get_root(parser));
        JsonNode *app = json_object_get_member(head, "app"), *settings = json_object_get_member(head, "s");
        if (!app || !JSON_NODE_HOLDS_VALUE(app) || g_strcmp0(json_node_get_string(app), "electoral-abomination")) why = "file.notElabs";
        else if (settings && JSON_NODE_HOLDS_OBJECT(settings)) {
          char *json = json_to_string(settings, FALSE), *ok = engine_call(e, "loadScenario", json, NULL);
          if (!strcmp(ok, "true")) why = NULL;
          g_free(ok);
          g_free(json);
        }
      }
      g_object_unref(parser);
    }
  }
  g_byte_array_unref(body);
  return why;
}
