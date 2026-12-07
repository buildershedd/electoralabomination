# Electoral Abomination, terminal edition

A Linux TTY program in C. It needs a terminal and a C compiler. It does not need Node, a browser, ncurses, or an X server.

```
make
./ea check          # apportionment and a 2024 electoral-vote check
./ea                # full-screen setup, when you are at a terminal
./ea tui            # the same, by name
./ea run            # one election, printed, and exit
./ea help
```

`ea run` takes `--chamber`, `--system`, `--formula`, `--size`, `--swing D=+3,R=-1`, `--threshold`, `--mene` / `--no-mene`, `--expanded` and `--json`.

This is the state-level model, not the precinct engine on the site. A place's seats follow its statewide vote. Winner-take-all, first past the post, MMP and parallel all give those seats to whoever is ahead. Proportional representation splits them with D'Hondt, Sainte-Laguë or Hare. House seats are Huntington–Hill, the same method as the site, from the same 2020 populations (`src/states.h`, generated from `src/data/base.ts`). Maine and Nebraska split their electors only when they have their real counts, 4 and 5.

`node tty/gen-states.mjs` rewrites `src/states.h` after the place table changes. `make` does not need Node.
