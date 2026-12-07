# Terminal edition. Needs a C compiler and a POSIX libc. Nothing else.
CC ?= gcc
CFLAGS ?= -std=c11 -Wall -Wextra -O2 -D_DEFAULT_SOURCE
LDFLAGS ?= -lm

SRCS = src/main.c src/sim.c src/cli.c src/tui.c src/term.c
BIN = ea

.PHONY: all check clean

all: $(BIN)

$(BIN): $(SRCS) src/sim.h src/cli.h src/tui.h src/term.h src/states.h
	$(CC) $(CFLAGS) -o $(BIN) $(SRCS) $(LDFLAGS)

check: $(BIN)
	./$(BIN) check

clean:
	rm -f $(BIN)
