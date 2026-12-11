# Electoral Abomination for macOS: the built app

`Electoral Abomination.zip` holds the native Mac app, version 3.3.3_1, built from this repository on
10 December 2026 (commit before this one), with the borders editor, cities/towns/roads, the precincts
layer, the coalition builder and Set up: universal (Apple silicon and Intel), macOS 15 or later, with the map
data, district plans and party symbols inside.

To run it: unzip, move **Electoral Abomination.app** to Applications, then right-click it and
choose **Open** the first time. It is signed ad hoc, not notarised, so macOS asks once.

To build a newer one, see [../README.md](../README.md) or use the builder in `tools/builder/`.
This zip is kept in the repository at the owner's request (`*.zip` is otherwise ignored), so it
does not update by itself when the code changes.
