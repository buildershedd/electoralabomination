#include "update.h"

#include <gio/gio.h>
#include <glib/gstdio.h>
#include <signal.h>
#include <sys/wait.h>
#include <unistd.h>

#define LATEST "https://api.github.com/repos/buildershedd/electoralabomination/releases/latest"
#define FILES "https://github.com/buildershedd/electoralabomination/releases/download/"

static int percent;

const char *update_target(void) {
  const char *img = g_getenv("APPIMAGE");
  if (!img || !*img || !g_file_test(img, G_FILE_TEST_IS_REGULAR)) return NULL;
  char *dir = g_path_get_dirname(img);
  const gboolean ok = g_access(dir, W_OK) == 0;
  g_free(dir);
  return ok ? img : NULL;
}

/* curl, else wget: what the system has (no TLS library to carry), run outside the AppImage's libraries */
static GSubprocess *fetch(const char *url, const char *to, GSubprocessFlags flags) {
  const gboolean curl = g_find_program_in_path("curl") != NULL;
  const char *a[] = { "curl", "-fsSL", "--proto", "=https", "--max-time", "900", "-H", "Accept: application/vnd.github+json", "-o", to ? to : "-", url, NULL };
  const char *b[] = { "wget", "-q", "--https-only", "--timeout=60", "-O", to ? to : "-", url, NULL };
  GSubprocessLauncher *l = g_subprocess_launcher_new(flags);
  g_subprocess_launcher_unsetenv(l, "LD_LIBRARY_PATH");
  GSubprocess *p = g_subprocess_launcher_spawnv(l, curl ? a : b, NULL);
  g_object_unref(l);
  return p;
}

char *update_latest(void) {
  GSubprocess *p = fetch(LATEST, NULL, G_SUBPROCESS_FLAGS_STDOUT_PIPE | G_SUBPROCESS_FLAGS_STDERR_SILENCE);
  if (!p) return NULL;
  char *out = NULL;
  const gboolean ok = g_subprocess_communicate_utf8(p, NULL, NULL, &out, NULL, NULL) && g_subprocess_get_successful(p);
  g_object_unref(p);
  if (!ok) g_clear_pointer(&out, g_free);
  return out;
}

int update_percent(void) { return g_atomic_int_get(&percent); }

gboolean update_install(const char *url, gsize size) {
  const char *img = update_target();
  if (!img || !g_str_has_prefix(url, FILES)) return FALSE;
  char *next = g_strconcat(img, ".new", NULL);
  g_atomic_int_set(&percent, 0);
  g_unlink(next);
  GSubprocess *p = fetch(url, next, G_SUBPROCESS_FLAGS_STDERR_SILENCE);
  gboolean ok = p != NULL;
  GStatBuf st;
  /* a child stays listed until it is waited for, so ask the system whether it has ended */
  while (ok) {
    const char *id = g_subprocess_get_identifier(p);
    if (!id) break;
    siginfo_t info = { 0 };
    if (waitid(P_PID, (id_t)g_ascii_strtoll(id, NULL, 10), &info, WEXITED | WNOHANG | WNOWAIT) != 0 || info.si_pid) break;
    if (size && g_stat(next, &st) == 0) g_atomic_int_set(&percent, (int)MIN(99, st.st_size * 100 / (goffset)size));
    g_usleep(200000);
  }
  if (ok) ok = g_subprocess_wait_check(p, NULL, NULL);
  g_clear_object(&p);
  /* the whole file, or none of it */
  ok = ok && g_stat(next, &st) == 0 && (!size || (gsize)st.st_size == size) && g_chmod(next, 0755) == 0 && g_rename(next, img) == 0;
  if (ok) {
    g_atomic_int_set(&percent, 100);
    /* start the new one once this one has gone (GTK would otherwise just raise the old window) */
    char pid[24];
    g_snprintf(pid, sizeof pid, "%ld", (long)getpid());
    const char *argv[] = { "/bin/sh", "-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.3; done; unset LD_LIBRARY_PATH APPDIR APPIMAGE ARGV0; exec \"$2\"", "sh", pid, img, NULL };
    ok = g_spawn_async(NULL, (char **)argv, NULL, G_SPAWN_DEFAULT, NULL, NULL, NULL, NULL);
  }
  if (!ok) g_unlink(next);
  g_free(next);
  return ok;
}
