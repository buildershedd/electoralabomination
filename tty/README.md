# Electoral Abomination, terminal edition

A Linux TTY program in C. It needs a terminal and a C compiler. It does not need Node, a browser, ncurses, or an X server.

```
make
./ea check          # apportionment and a 2024 electoral-vote check
./ea                # the Terminal theme, full screen, when you are at a terminal
./ea tui            # the same, by name
./ea run            # one election, printed, and exit
./ea help
```

Full screen, `ea` is the Terminal theme: a status line (the title, the chamber, each party's seats, how many are needed), a command line in the left frame (`ea>`, `help` lists the commands), the map in ASCII on the right (state shapes, a block for the margin, the place code on top of it), and the function keys along the bottom (F1 help, F2 results, F3 setup, F4 canvass, F5 rerun, F6 setup, F8 undo, F9 reset, Esc back). Click a place, or type `state TX`. `theme ballot` or `quit` leaves. Up and down recall what you typed; Tab completes. Expanded mode uses the place grid instead, because those places are not on the state map.

`ea run` takes `--chamber`, `--system`, `--formula`, `--size`, `--swing D=+3,R=-1`, `--threshold`, `--mene` / `--no-mene`, `--expanded` and `--json`.

This is the state-level model, not the precinct engine on the site. A place's seats follow its statewide vote. Winner-take-all, first past the post, MMP and parallel all give those seats to whoever is ahead. Proportional representation splits them with D'Hondt, Sainte-Laguë or Hare. House seats are Huntington–Hill, the same method as the site, from the same 2020 populations (`src/states.h`, generated from `src/data/base.ts`). Maine and Nebraska split their electors only when they have their real counts, 4 and 5.

`node tty/gen-states.mjs` rewrites `src/states.h` after the place table changes. `node tty/gen-usmap.mjs` rewrites the state-shape map in `src/usmap.h`. `make` does not need Node.
