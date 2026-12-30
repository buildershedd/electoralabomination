/* The web app's engine (mac/core, bundled into core.js) run by JavaScriptCoreGTK. Every front shares this: it asks
 * for JSON and sends actions, and computes nothing itself. */
#ifndef EA_ENGINE_H
#define EA_ENGINE_H
#include <glib.h>
#include <json-glib/json-glib.h>

G_BEGIN_DECLS
typedef struct Engine Engine;

/* data: the folder holding core.js and data/ (public/'s files). Null on failure, with the reason printed. */
Engine *engine_new(const char *data, const char *lang);
/* saves the scenario and frees */
void engine_free(Engine *e);
/* whether the intro film is due: 0 no, 1 a first start, 2 the first since an update (this app had been used).
 * engine_intro_seen marks it done. */
int engine_intro_due(Engine *e);
void engine_intro_seen(Engine *e);
/* EA.<name>(string args, ending in NULL), as the text it returned ("" for nothing). Free with g_free. */
char *engine_call(Engine *e, const char *name, ...) G_GNUC_NULL_TERMINATED;
/* EA.<name>(value, digits), the engine's number formatting */
char *engine_format(Engine *e, const char *name, double value, int digits);
/* the same, read as JSON; null if it wasn't. Free with json_node_unref. */
JsonNode *engine_json(Engine *e, const char *name, const char *arg);
/* EA.act({type, value}); value is a string, or null */
void engine_act(Engine *e, const char *type, const char *value);
/* the same with a number or a true/false, as the sliders and toggles send */
void engine_act_number(Engine *e, const char *type, double value);
void engine_act_bool(Engine *e, const char *type, gboolean value);
/* a page's control was used (item: one of EA.page()'s; value: what it was set to, or null; takes the value).
 * Returns EA.pageAct's answer, {open} or {text}; free with json_node_unref. */
JsonNode *engine_page_act(Engine *e, JsonObject *item, JsonNode *value);
/* the same for an action with no item: a type and, if any, a value (taken) */
JsonNode *engine_page_do(Engine *e, const char *type, JsonNode *value);
/* the last error the script raised, or null */
const char *engine_error(Engine *e);

/* where core.js is: $EA_DATA, beside the program, or the installed share folder. Free with g_free. */
char *engine_find_data(void);
/* "de_DE.UTF-8" → "de" */
char *engine_system_lang(void);
/* Opens an .elabs file. NULL when it opened; else the key of the message to show. */
const char *engine_open_file(Engine *e, const char *path);
/* The same, taking only the parts named ("parties,candidates"; "" for the whole file). */
const char *engine_open_parts(Engine *e, const char *path, const char *only);
/* Writes the scenario and its pictures as an .elabs file. */
gboolean engine_save_file(Engine *e, const char *path);
/* "elabs 2026-12-03 2251.elabs". Free with g_free. */
char *engine_file_name(void);
G_END_DECLS
#endif
