# Electoral Abomination for macOS: the built app

`Electoral Abomination 3.8.dmg` holds the native Mac app, version 3.8 (build 29), built on
the owner's Mac on 24 December 2026: universal (Apple silicon and Intel), macOS 15 or later, with
the map data, district plans and party symbols inside. Its world map has the real constituencies of
Britain, Germany, Japan and South Korea.

Its icon is the drawn picture of the Liquid Glass one (see "The icon" in [../README.md](../README.md)):
that Mac's Xcode had been updated and not opened since, so it couldn't compile the live icon.

To run it: open the .dmg, drag **Electoral Abomination.app** to Applications, then right-click it
and choose **Open** the first time. It is signed ad hoc, not notarised, so macOS asks once.

The owner wants the Mac app released as this .dmg only: no zip of it.

To build a newer one, see [../README.md](../README.md) or use the builder in `tools/builder/`.
The .dmg is kept in the repository at the owner's request, so it does not update by itself when
the code changes.
