# The native Linux app: one engine host (src/engine.c) under each front.
#   ./build-resources.sh && make && make test
# One front alone: make build/electoral-abomination-gtk (or -qt, -tty).
CFLAGS ?= -O2 -g
CFLAGS += -Wall -Wextra -Wno-unused-parameter
CORE := javascriptcoregtk-6.0 json-glib-1.0
FILM := gstreamer-1.0 gstreamer-app-1.0 gstreamer-video-1.0 pangocairo fontconfig
B := build

all: $(B)/electoral-abomination-tty $(B)/electoral-abomination-gtk $(B)/electoral-abomination-qt

$(B):
	mkdir -p $(B)

$(B)/electoral-abomination-tty: src/tty.c src/engine.c src/engine.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE) ncursesw) src/tty.c src/engine.c -o $@ $(shell pkg-config --libs $(CORE) ncursesw)

$(B)/electoral-abomination-gtk: src/gtk.c src/map.c src/map.h src/world.c src/world.h ../common/geo.h src/engine.c src/engine.h src/intro.c src/intro.h src/update.c src/update.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE) libadwaita-1 $(FILM)) src/gtk.c src/map.c src/world.c src/engine.c src/intro.c src/update.c -o $@ $(shell pkg-config --libs $(CORE) libadwaita-1 $(FILM)) -lm

$(B)/engine.o: src/engine.c src/engine.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE)) -c src/engine.c -o $@
$(B)/map.o: src/map.c src/map.h src/engine.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE)) -c src/map.c -o $@
# (QT_NO_KEYWORDS: GLib's headers use `signals` as a name)
$(B)/world.o: src/world.c src/world.h ../common/geo.h src/engine.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE)) -c src/world.c -o $@

$(B)/intro.o: src/intro.c src/intro.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE) $(FILM)) -c src/intro.c -o $@

$(B)/update.o: src/update.c src/update.h | $(B)
	$(CC) $(CFLAGS) $(shell pkg-config --cflags $(CORE)) -c src/update.c -o $@

$(B)/electoral-abomination-qt: src/qt.cpp src/intro.h src/update.h $(B)/update.o $(B)/engine.o $(B)/map.o $(B)/world.o $(B)/intro.o
	$(CXX) -std=c++17 -fPIC -DQT_NO_KEYWORDS $(CFLAGS) $(shell pkg-config --cflags $(CORE) Qt6Widgets $(FILM)) src/qt.cpp $(B)/engine.o $(B)/map.o $(B)/world.o $(B)/intro.o $(B)/update.o -o $@ $(shell pkg-config --libs $(CORE) Qt6Widgets $(FILM)) -lm

PREFIX ?= /usr/local
install: all
	install -d $(DESTDIR)$(PREFIX)/bin $(DESTDIR)$(PREFIX)/share/electoral-abomination $(DESTDIR)$(PREFIX)/share/applications
	install -m755 $(B)/electoral-abomination-tty $(B)/electoral-abomination-gtk $(B)/electoral-abomination-qt $(DESTDIR)$(PREFIX)/bin
	cp -rL $(B)/resources/. $(DESTDIR)$(PREFIX)/share/electoral-abomination
	install -d $(DESTDIR)$(PREFIX)/share/mime/packages
	install -m644 elabs-mime.xml $(DESTDIR)$(PREFIX)/share/mime/packages/electoral-abomination.xml
	install -m644 electoral-abomination-gtk.desktop electoral-abomination-qt.desktop $(DESTDIR)$(PREFIX)/share/applications
	install -Dm644 ../../public/favicon.svg $(DESTDIR)$(PREFIX)/share/icons/hicolor/scalable/apps/electoral-abomination.svg

# the engine and real results, through the terminal front
test: $(B)/electoral-abomination-tty
	./test.sh

clean:
	rm -f $(B)/electoral-abomination-* $(B)/*.o
.PHONY: all clean install test
