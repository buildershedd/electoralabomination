// The toolbar's icons, from what the running Windows ships: Segoe Fluent Icons on 11, Segoe MDL2 Assets on 10,
// Segoe UI Symbol on 8 and 8.1, and on 7 the system's own colour icons, as Aero's toolbars had.
#pragma once
#include <windows.h>
#include <commctrl.h>

enum { ICON_MENU, ICON_AGAIN, ICON_UNDO, ICON_RESET, ICON_COPY, ICON_PASTE, ICONS };
// 7, 8, 10 or 11: the version really running
int windows_version();
// ICONS images, `size` pixels square, in the order above
HIMAGELIST toolbar_icons(int windows, int size, HINSTANCE instance);
