#pragma once
/* Updating the AppImage from GitHub releases, for the GTK and Qt fronts. The engine decides whether a release
 * is newer (EA.update, src/state/update.ts); this fetches, downloads and swaps. Only an AppImage that can be
 * replaced updates itself; a copy built or installed another way never asks. */
#include <glib.h>

#ifdef __cplusplus
extern "C" {
#endif

/* the AppImage this app runs from, if it can replace itself; else NULL (don't ask GitHub at all) */
const char *update_target(void);
/* the latest release as GitHub tells it (free it), or NULL. Slow: call from a thread. */
char *update_latest(void);
/* download a release file beside the AppImage, put it in the AppImage's place and arrange for it to start
 * once this process has gone. Slow: call from a thread. FALSE leaves the old one as it was. */
gboolean update_install(const char *url, gsize size);
/* how far the download has got, 0–100 */
int update_percent(void);

#ifdef __cplusplus
}
#endif
