# The icon sets of the system themes

Each theme shows its own system's icons. Every one here is an existing icon; none was drawn by us.
`tools/icons/sets.py` packs a folder into `public/icons/<theme>.css`, which loads only while that theme is on.
Look in the set for a new one before drawing anything.

| Theme | Set | Whose | Licence | From |
| --- | --- | --- | --- | --- |
| `material` | Material Symbols (rounded, weight 400) | Google | Apache 2.0 | npm @material-symbols/svg-400 0.51.0 |
| `marshmallow` | Material Icons (filled) | Google | Apache 2.0 | npm @material-design-icons/svg 0.14.15 |
| `holo` | Android 4.3: the framework and its own apps | The Android Open Source Project | Apache 2.0 | LineageOS android_packages_apps_* (cm-10.2) and aosp-mirror platform_frameworks_base (kitkat-release) |
| `fluent` | Fluent UI System Icons (20 regular) | Microsoft | MIT | npm @fluentui/svg-icons 1.1.348 |
| `metro` | Symbols, the icon font of WinJS (Windows 8.1's app bar icons) | Microsoft | Apache 2.0 | github.com/winjs/winjs src/fonts/Symbols.ttf |
| `glass` | Framework7 Icons | Vladimir Kharlampidi | MIT | npm framework7-icons 5.0.5 |

Apple's SF Symbols may not be shipped outside Apple's systems, so Liquid Glass uses Framework7's look-alikes.
Metro keeps only the icons of its app bar, the map's round buttons and the way back: the rest of its column below is where
the others are, if they're ever wanted. Its buttons are words, as in Windows 8.
Holo's few gaps (a map, land, a city, roads, a building) are filled from Material Icons, Google's next set.

| Name | material | marshmallow | holo | fluent | metro | glass |
| --- | --- | --- | --- | --- | --- | --- |
| `panel` | menu | menu | Material Icons, menu | navigation | U+E115 | sidebar_left |
| `resim` | casino | casino | Browser, ic_refresh_holo_dark.png | arrow_sync | U+E117 | arrow_2_circlepath |
| `setup` | wand_stars | auto_fix_high | Gallery2, ic_enhance.png | wand | U+E15E | wand_stars |
| `more` | more_vert | more_vert | frameworks/base, ic_menu_moreoverflow_normal_holo_dark.png | more_horizontal | U+E10C | ellipsis |
| `language` | translate | translate | Settings, ic_settings_language.png | local_language | U+E164 | textformat_alt |
| `theme` | palette | palette | Calendar, ic_menu_colorpicker_holo_dark.png | color | U+E193 | paintbrush |
| `dark` | dark_mode | brightness_2 | Settings, ic_settings_display.png | weather_moon | U+E18A | moon |
| `sound` | volume_up | volume_up | Settings, ic_settings_sound.png | speaker_2 | U+E15D | speaker_2 |
| `flat` | map | map | Material Icons, map | map | U+E1C4 | map |
| `globe` | public | public | Browser, ic_web_holo_dark.png | globe | U+E12B | globe |
| `add` | add_location_alt | add_location | Settings, ic_location.png | location_add | U+E139 | map_pin_ellipse |
| `land` | landscape | terrain | Material Icons, terrain | mountain_trail | U+E128 | square_stack_3d_up |
| `seats` | event_seat | event_seat | frameworks/base, ic_menu_selectall_holo_dark.png | grid_dots | U+E179 | square_grid_3x2 |
| `clear` | opacity | opacity | Camera, ic_effects_holo_light.png | transparency_square | U+E295 | circle_lefthalf_fill |
| `select` | ink_selection | touch_app | frameworks/base, ic_commit_search_api_holo_dark.png | select_object | U+E1E3 | lasso |
| `cities` | location_city | location_city | Material Icons, location_city | city | U+E161 | building_2 |
| `towns` | cottage | home | Browser, ic_home_holo_dark.png | home | U+E1C3 | house |
| `roads` | road | directions | Material Icons, directions | road | U+E1D1 | car_fill |
| `districts` | dashboard | dashboard | Settings, ic_tab_selected_all.png | board | U+E138 | square_split_2x2 |
| `counties` | layers | layers | Browser, ic_windows_holo_dark.png | layer | U+E14C | layers |
| `precincts` | how_to_vote | how_to_vote | Contacts, ic_groups_holo_dark.png | vote | U+E125 | tray_full |
| `zin` | add | add | Settings, ic_menu_add.png | add | U+E109 | plus |
| `zout` | remove | remove | Material Icons, remove | subtract | U+E108 | minus |
| `fit` | fit_screen | zoom_out_map | Material Icons, zoom_out_map | page_fit | U+E1D8 | arrow_up_left_arrow_down_right |
| `full` | fullscreen | fullscreen | Email, ic_exchange_minitab_selected.png | full_screen_maximize | U+E1D9 | viewfinder |
| `back` | arrow_back | arrow_back | frameworks/base, ic_ab_back_holo_dark_am.png | arrow_left | U+E112 | chevron_left |
| `close` | close | close | Browser, ic_close_window_holo_dark.png | dismiss | U+E10A | xmark |
| `check` | check | check | frameworks/base, ic_cab_done_holo_dark.png | checkmark | U+E10B | checkmark_alt |
| `chevron` | keyboard_arrow_down | arrow_drop_down | frameworks/base, ic_find_next_holo_dark.png | chevron_down | U+E019 | chevron_down |
| `search` | search | search | frameworks/base, ic_menu_search_holo_dark.png | search | U+E11A | search |
| `tv` | live_tv | live_tv | frameworks/base, ic_media_route_off_holo_dark.png | tv | U+E173 | tv |
| `clock` | schedule | access_time | Browser, ic_history_holo_dark.png | clock | U+E121 | clock |
| `elections` | ballot | ballot | Settings, ic_settings_notifications.png | clipboard_task_list_ltr | U+E133 | square_list |
| `infobox` | article | description | Phone, ic_text_holo_dark.png | document_text | U+E12A | doc_text |
| `borders` | edit_location_alt | edit_location | Calendar, ic_menu_compose_holo_dark.png | draw_shape | U+E104 | pencil_outline |
| `plus` | add | add | Settings, ic_menu_add.png | add | U+E109 | plus |
| `share` | share | share | Browser, ic_share_holo_dark.png | share | U+E167 | square_arrow_up |
| `save` | save | save | Settings, ic_menu_save.png | save | U+E105 | square_arrow_down |
| `open` | folder_open | folder_open | Browser, ic_folder_holo_dark.png | folder_open | U+E188 | folder |
| `reset` | restart_alt | restore | DeskClock, ic_reset_normal.png | arrow_reset | U+E1CD | arrow_counterclockwise |
| `undo` | undo | undo | Gallery2, ic_menu_revert_holo_dark.png | arrow_undo | U+E10E | arrow_uturn_left |
| `redo` | redo | redo | Material Icons, redo | arrow_redo | U+E10D | arrow_uturn_right |
| `paint` | brush | brush | Calendar, ic_menu_compose_holo_dark.png | paint_brush | U+E104 | paintbrush |
| `precinct` | draw | edit | Gallery2, ic_menu_edit_holo_dark.png | edit | U+E104 | pencil |
| `fill` | format_color_fill | format_color_fill | Gallery2, ic_tint.png | paint_bucket | U+E191 | square_fill |
| `country` | flag | flag | Browser, ic_web_holo_dark.png | flag | U+E129 | flag |
| `bucket` | colors | format_paint | Calendar, ic_menu_colorpicker_holo_dark.png | color_fill | U+E193 | drop_fill |
| `pick` | colorize | colorize | Material Icons, colorize | eyedropper | U+E1D2 | eyedropper |
| `pan` | pan_tool | pan_tool | Settings, ic_settings_accessibility.png | arrow_move | U+E1E3 | hand_raised |
| `house` | account_balance | account_balance | Material Icons, account_balance | building_government | U+E1D3 | building_columns_fill |
| `senate` | account_balance | account_balance | Material Icons, account_balance | building_bank | U+E125 | building_columns |
| `president` | person | person | Settings, ic_see_contacts_holo_dark.png | person | U+E13D | person |
| `home` | home | home | Browser, ic_home_holo_dark.png | home | U+E10F | house |
| `gear` | settings | settings | Settings, ic_settings_advanced.png | settings | U+E115 | gear_alt |
| `page` | note_add | note_add | Material Icons, note_add | document_add | U+E132 | doc |
| `info` | info | info | Settings, ic_settings_about.png | info | U+E171 | info_circle |

Holo also has the framework's own `radio`, `radio-on`, `checkbox` and `checkbox-on` (frameworks/base, btn_radio_*_holo_dark.png and btn_check_*_holo_dark.png), in their own colours.

## aqua

Oxygen, KDE's icon set of the years Aqua was new in (Debian's `oxygen-icon-theme` 5.115, LGPL-3 or later,
https://invent.kde.org/frameworks/oxygen-icons5; Nuno Pinheiro, David Vignoni, David Miller, Johann Ollivier
Lapeyre, Kenneth Wimer, Riccardo Iaconelli). Apple's own can't be had freely, and these are the nearest: the
same photographic objects under the same light. In their own colours; the 64 px drawing, or the 48.
panel categories/preferences-system; resim actions/roll; setup actions/tools-wizard; flat mimetypes/application-vnd-google-earth-kml; globe categories/applications-internet; add actions/list-add; land apps/preferences-desktop-wallpaper; clear actions/layer-visible-on; select actions/edit-select; cities actions/view-bank; towns actions/go-home; roads actions/milestone; districts actions/office-chart-pie; counties actions/insert-table; precincts actions/view-task; zin actions/zoom-in; zout actions/zoom-out; fit actions/view-restore; full actions/view-fullscreen.

## redmond

Microsoft's own toolbar pictures of the late 1990s, from the samples that came with Visual C++
(https://github.com/microsoft/VCSamples, MIT, Copyright (c) Microsoft Corporation): 16 pixels, 16 colours,
cut from their strips with the grey, green or magenta ground taken out. Drawn at whole pixels.

- `VC2008Samples/ComTypeLibfor7/inproc/ipdrive/res/toolbar.bmp`: save, open
- `VC2008Samples/MFC/advanced/dllhusk/res/dllhusk.ico (halved)`: roads
- `VC2008Samples/MFC/general/CmnCtrl1/res/cpalette.bmp`: borders, select
- `VC2008Samples/MFC/general/SimpleImage/res/toolbar1.bmp`: fit
- `VC2008Samples/MFC/general/docktool/res/cdebug.bmp`: clear
- `VC2008Samples/MFC/general/npp/res/toolbar.bmp`: add
- `VC2008Samples/MFC/general/rowlist/res/toolbar.bmp`: counties
- `VC2008Samples/MFC/internet/HTMLEdit/res/id_toolb.bmp`: copylink
- `VC2008Samples/MFC/ole/TstCon/res/Toolbar.bmp`: setup
- `VC2008Samples/MFC/ole/oleview/iviewers/res/imagelis.bmp`: places, place
- `VC2008Samples/MFC/ole/oleview/res/toolbar.bmp`: chamber, system, baseline, precincts
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/IEDemo/res/menu_images_16.bmp`: refresh, home, towns
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/adnanced.bmp`: back, forward, up, tree
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/mail.bmp`: infobox, parties, issues
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/menu_image.bmp`: decade, person
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/outlooks.bmp`: root
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/pages1.bmp`: folder
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/OutlookDemo/res/web.bmp`: globe
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/PaletteDemo/res/palette.bmp`: night, size, picture, land
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/PropSheetDemo/res/icons_small.bmp`: cities
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/ToolbarDateTimePicker/res/Toolbar.bmp`: clock
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/TrayMenu/res/menuimag.bmp`: districts
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/VisualStudioDemo/res/Toolbar.bmp`: undo
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/VisualStudioDemo/res/menuimages.bmp`: overview, seats, info, options
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/VisualStudioDemo/res/resource.bmp`: folderopen, flat
- `VC2010Samples/MFC/Visual C++ 2008 Feature Pack/WordPad/res/toolbar_images.bmp`: help

## carbon

Carbon icons, IBM's own (npm @carbon/icons 11.94.0, Apache 2.0, the 32 px drawings).
panel menu; resim renew; setup magic-wand; more settings--adjust; language translate; theme color-palette; dark asleep; sound volume--up; flat map; globe earth--americas; add location--save; land mountain; seats list--boxes; clear opacity; select select--01; cities enterprise; towns home; roads road; districts map-boundary; counties data-vis--1; precincts task; zin add; zout subtract; fit center-to-fit; full maximize; back arrow--left; close close; check checkmark; chevron chevron--down; search search; tv screen; clock time; elections list--checked; infobox document; borders edit; plus add; share share; save save; open folder--open; reset reset; undo undo; redo redo; paint paint-brush; precinct pen; fill area--custom; country flag; bucket rain-drop; pick eyedropper; pan move; house building; senate finance; president user; home home; gear settings; page document--blank; info information; arrow arrow--right; upload upload.

## ribbon

The large icons of the Ribbon layout, one set to a system (`tools/icons/ribbon/<set>/`, packed by
`tools/icons/ribbon.py` into `public/icons/ribbon/<set>.css`; which theme takes which is `RIBBON_ICONS` in
`src/theme/themes.ts`).

- regular, bold, fill, light, duotone: Phosphor Icons 2.1.1 (npm @phosphor-icons/core, MIT). They also fill the gaps in
  adwaita, breeze and encyclopedia.
- material: Material Symbols, rounded (npm @material-symbols/svg-400 0.51.0, Apache 2.0).
- marshmallow: Material Icons, filled (npm @material-design-icons/svg 0.14.15, Apache 2.0). holo: from the Holo icons above
  and the same set.
- fluent: Fluent UI System Icons, in colour (npm @fluentui/svg-icons 1.1.348, MIT). metro: the Symbols font of WinJS (MIT),
  its gaps from Fluent UI System Icons, filled.
- carbon: Carbon icons (npm @carbon/icons 11.94.0, Apache 2.0).
- glass: Framework7 Icons (npm framework7-icons 5.0.5, MIT).
- terminal: Pixelarticons (npm pixelarticons 2.4.2, MIT).
- encyclopedia: Codex icons (npm @wikimedia/codex-icons 2.6.0, MIT).
- adwaita: adwaita-icon-theme 46.0 (CC BY-SA 3.0 or LGPL 3). breeze: breeze-icon-theme 5.115 (LGPL 3).
- aqua: Oxygen icons 5.115 (LGPL 3), its flags Aero's own. view: Aero's own pictures (above) and Oxygen.
- redmond: Aero's own pictures, brought down to 32 x 32 and the 16 colours.
