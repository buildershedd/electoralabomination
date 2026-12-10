# Sharing and saving

[Documentation home](../README.md)

## Share links

The address bar always holds the current scenario after `#`, so copying the address shares it.
The link carries only what differs from the defaults (a template is a few dozen characters), and
includes edited borders and hand-drawn districts (compressed). Older links still open.

## Pictures

Uploaded pictures (candidates, party symbols, the network logo and presenters) are kept in this
browser and stored on the server under an id; a share link that carries pictures ends in `-p-`
and that id, and opening it loads the same pictures. (Older links used `~p~`.)

## Scenario files (.elabs)

**Save file** writes everything a share link carries, plus the uploaded pictures and the
election-night setup (look, presenter edits, night number and polling miss), into one compressed
`.elabs` file that opens without a server. **Open file**, or dropping the file on the page, loads it.

- In the browser the file downloads.
- In the Android app it is saved to `Documents/Electoral Abomination/` (or handed to the share sheet).
- The Mac app reads and writes the same format.

The format is described in [File formats](../dev/formats.md).

## Theme files

Themes are shared as `.elabstyle` files; see [Themes](themes.md#theme-files).
