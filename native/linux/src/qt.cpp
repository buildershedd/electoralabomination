// The Qt 6 front: the GTK front's twin (settings, map and results in the app's layouts, and the other screens from
// the engine's lists of controls), a thin C++ layer over the same C engine host and map.
#include "intro.h"
#include "update.h"
#include "map.h"
#include "world.h"
#include <QDesktopServices>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMessageBox>
#include <QPointer>
#include <QProgressDialog>
#include <QThread>
#include <QUrl>
#include <QtWidgets>
#include <functional>

static const char *const LAY_ID[] = { "mac", "ribbon", "classic", "ballot", "neo", "command" };
enum Layout { LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAY_NEO, LAY_COMMAND, LAYS };

static QString str(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : nullptr;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? QString::fromUtf8(json_node_get_string(n)) : QString();
}
static double num(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : nullptr;
  return n && JSON_NODE_HOLDS_VALUE(n) ? json_node_get_double(n) : 0;
}
// (not every control has the member asked for: none is not an error)
static JsonArray *arr(JsonObject *o, const char *k) { return json_object_has_member(o, k) ? json_object_get_array_member(o, k) : nullptr; }
static guint len(JsonArray *a) { return json_array_get_length(a); }
static JsonObject *at(JsonArray *a, guint i) { return json_array_get_object_element(a, i); }
static double element(JsonArray *a, guint i) { return i < len(a) ? json_array_get_double_element(a, i) : 0; }

static QString take(char *s) {
  QString q = QString::fromUtf8(s);
  g_free(s);
  return q;
}

struct Json {
  JsonNode *node;
  Json(Engine *e, const char *name, const char *arg = nullptr) : node(engine_json(e, name, arg)) {}
  ~Json() { if (node) json_node_unref(node); }
  JsonObject *object() const { return node && JSON_NODE_HOLDS_OBJECT(node) ? json_node_get_object(node) : nullptr; }
  JsonArray *array() const { return node && JSON_NODE_HOLDS_ARRAY(node) ? json_node_get_array(node) : nullptr; }
};

/* ── the map ── */
class MapView : public QWidget {
public:
  Map *map = nullptr;
  std::function<void(const QString &)> picked;
  /** the borders editor: "down", "move" (onto another shape), "up" */
  std::function<void(const char *, const Shape *, QPointF)> pointed;
  bool paint = false;
  double zoom = 1;
  QPointF pan;
  World *world = nullptr; // the results map (world.c); `map` is the borders editor's
  std::function<void(const QString &, bool)> add; // land clicked while adding it; true: its whole country
  std::function<void()> stopped;                  // Esc while picking with the keys
  QWidget *corner = nullptr; // the zoom buttons
  ~MapView() override {
    map_free(map);
  }
  void zoomBy(double f, QPointF at) {
    if (!paint) {
      world_zoom(world, f < 0.1 ? 0 : f, at.x(), at.y());
      update();
      return;
    }
    const double z = qBound(1.0, zoom * f, 40.0), k = z / zoom;
    const QPointF middle(width() / 2.0, height() / 2.0); // the point under the pointer stays put
    pan = z == 1 ? QPointF() : (at - middle) - (at - middle - pan) * k;
    zoom = z;
    update();
  }
  void set(Map *m) {
    map_free(map);
    map = m;
    update();
  }

protected:
  QTransform fit() const {
    const double k = qMin((width() - 8) / map->width, (height() - 8) / map->height) * zoom;
    return QTransform(k, 0, 0, k, (width() - map->width * k) / 2 - map->x * k + pan.x(), (height() - map->height * k) / 2 - map->y * k + pan.y());
  }
  void resizeEvent(QResizeEvent *) override {
    if (corner) corner->move(layoutDirection() == Qt::RightToLeft ? 8 : width() - corner->width() - 8, 8);
  }
  // ── the results map, as QPainter draws it (world.c) ──
  static QPainterPath rings(const double *xy, const int *counts, int n, bool closed) {
    QPainterPath p; // (even-odd is QPainterPath's own rule)
    for (int k = 0; k < n; xy += 2 * counts[k], k++) {
      p.moveTo(xy[0], xy[1]);
      for (int i = 1; i < counts[k]; i++) p.lineTo(xy[2 * i], xy[2 * i + 1]);
      if (closed) p.closeSubpath();
    }
    return p;
  }
  static QColor colour(const double *c) { return QColor::fromRgbF(float(c[0]), float(c[1]), float(c[2]), float(c[3])); }
  static void finish(QPainter *cr, const QPainterPath &p, const double *fill, const double *stroke, double width) {
    if (fill) cr->fillPath(p, colour(fill));
    if (stroke) cr->strokePath(p, QPen(colour(stroke), width, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
  }
  static void paintPath(void *ctx, const double *xy, const int *counts, int n, int closed, const double *fill, const double *stroke, double width) {
    finish(static_cast<QPainter *>(ctx), rings(xy, counts, n, closed), fill, stroke, width);
  }
  static void paintClip(void *ctx, const double *xy, const int *counts, int n) {
    auto *cr = static_cast<QPainter *>(ctx);
    cr->save();
    cr->setClipPath(rings(xy, counts, n, true));
  }
  static void paintUnclip(void *ctx) { static_cast<QPainter *>(ctx)->restore(); }
  static void paintCircle(void *ctx, double x, double y, double r, const double *fill, const double *stroke, double width) {
    QPainterPath p;
    p.addEllipse(QPointF(x, y), r, r);
    finish(static_cast<QPainter *>(ctx), p, fill, stroke, width);
  }
  static void paintText(void *ctx, const char *text, double x, double y, int centred, const double *ink, const double *edge) {
    auto *cr = static_cast<QPainter *>(ctx);
    const QString s = QString::fromUtf8(text);
    QFont f = cr->font();
    f.setBold(true);
    const QFontMetricsF m(f);
    QPainterPath p;
    p.addText(centred ? x - m.horizontalAdvance(s) / 2 : x, y + m.capHeight() / 2, f, s);
    cr->strokePath(p, QPen(colour(edge), 3));
    cr->fillPath(p, colour(ink));
  }
  void paintWorld() {
    static const Painter painter = { paintPath, paintClip, paintUnclip, paintCircle, paintText };
    QPainter cr(this);
    cr.setRenderHint(QPainter::Antialiasing);
    QFont f = font();
    f.setPointSizeF(f.pointSizeF() * 0.85);
    cr.setFont(f);
    world_draw(world, &painter, &cr, width(), height(), palette().color(QPalette::Window).lightness() < 128);
  }
  int last[3] = { -2, -2, -2 };
  QPointF from;
  void point(const char *phase, QPointF at) {
    const QPointF w = fit().inverted().map(at);
    const Shape *s = map_shape_at(map, w.x(), w.y());
    if (!qstrcmp(phase, "move") && (!s || (s->id[0] == last[0] && s->id[1] == last[1] && s->id[2] == last[2]))) return;
    for (int i = 0; i < 3; i++) last[i] = s ? s->id[i] : -1;
    if (pointed) pointed(phase, s, w);
  }
  bool dragged = false;
  QPointF down;
  void mousePressEvent(QMouseEvent *e) override {
    from = e->position() - pan;
    down = e->position();
    dragged = false;
    if (paint) {
      if (map && map->width > 0 && e->button() == Qt::LeftButton) point("down", e->position());
    } else setFocus(Qt::MouseFocusReason);
  }
  void mouseMoveEvent(QMouseEvent *e) override {
    if (!paint) {
      if (!(e->buttons() & Qt::LeftButton) || (!dragged && (e->position() - down).manhattanLength() < 4)) return;
      dragged = true;
      world_drag(world, e->position().x() - down.x(), e->position().y() - down.y());
      down = e->position();
      update();
      return;
    }
    if (!map || map->width <= 0) return;
    if (e->buttons() & Qt::RightButton) {
      pan = e->position() - from;
      update();
    } else if (e->buttons() & Qt::LeftButton) {
      point("move", e->position());
    }
  }
  void wheelEvent(QWheelEvent *e) override {
    if (e->angleDelta().y() && (!paint || map)) zoomBy(e->angleDelta().y() > 0 ? 1.25 : 0.8, e->position());
    else e->ignore();
  }
  void keyPressEvent(QKeyEvent *e) override {
    Tools *t = world_tools(world);
    if (paint || !t->selecting) return QWidget::keyPressEvent(e);
    switch (e->key()) {
    case Qt::Key_Left: world_step(world, -1, 0); break;
    case Qt::Key_Right: world_step(world, 1, 0); break;
    case Qt::Key_Up: world_step(world, 0, -1); break;
    case Qt::Key_Down: world_step(world, 0, 1); break;
    case Qt::Key_Return: case Qt::Key_Enter: case Qt::Key_Space:
      if (world_cursor(world) && picked) picked(QString::fromUtf8(world_cursor(world)));
      break;
    case Qt::Key_Escape:
      if (stopped) stopped();
      break;
    default: return QWidget::keyPressEvent(e);
    }
    update();
  }
  static void trace(QPainterPath &p, const GArray *rings, bool closed) {
    for (guint k = 0; k < rings->len; k++) {
      const Ring *r = &g_array_index(rings, Ring, k);
      p.moveTo(r->xy[0], r->xy[1]);
      for (int i = 1; i < r->n; i++) p.lineTo(r->xy[2 * i], r->xy[2 * i + 1]);
      if (closed) p.closeSubpath();
    }
  }
  void paintEvent(QPaintEvent *) override {
    if (!paint) return paintWorld();
    if (!map || map->width <= 0) return;
    QPainter cr(this);
    cr.setRenderHint(QPainter::Antialiasing);
    cr.setTransform(fit());
    const GArray *within = nullptr;
    cr.save();
    for (guint i = 0; i < map->shapes->len; i++) {
      const Shape *s = &g_array_index(map->shapes, Shape, i);
      if (s->within != within) {
        within = s->within;
        cr.restore();
        cr.save();
        if (within) {
          QPainterPath clip;
          trace(clip, within, true);
          cr.setClipPath(clip);
        }
      }
      QPainterPath p; // (even-odd is QPainterPath's own rule)
      trace(p, s->rings, true);
      const QColor fill = QColor::fromRgbF(float(s->r), float(s->g), float(s->b));
      QPen seam(fill, 0.6);
      seam.setCosmetic(true); // closes the seams between neighbours
      cr.setPen(seam);
      cr.setBrush(fill);
      cr.drawPath(p);
    }
    cr.restore();
    QPainterPath lines;
    trace(lines, map->lines, false);
    QPen white(Qt::white, 1.2);
    white.setCosmetic(true);
    cr.setPen(white);
    cr.setBrush(Qt::NoBrush);
    cr.drawPath(lines);
    const QTransform t = fit();
    if (!map->labels->len) return;
    cr.resetTransform();
    QFont f = font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * 0.85);
    const QFontMetricsF m(f);
    for (guint i = 0; i < map->labels->len; i++) {
      const Label *l = &g_array_index(map->labels, Label, i);
      const QString text = QString::fromUtf8(l->text);
      const QPointF at = t.map(QPointF(l->x, l->y));
      QPainterPath path;
      path.addText(at.x() - m.horizontalAdvance(text) / 2, at.y() + m.capHeight() / 2, f, text);
      cr.strokePath(path, QPen(QColor(255, 255, 255, 220), 3));
      cr.fillPath(path, QColor(18, 18, 18));
    }
  }
  void mouseReleaseEvent(QMouseEvent *e) override {
    if (e->button() != Qt::LeftButton) return;
    if (paint) {
      if (map && map->width > 0 && pointed) pointed("up", nullptr, QPointF());
      return;
    }
    if (dragged) return;
    gboolean land = FALSE;
    const char *place = world_click(world, e->position().x(), e->position().y(), &land);
    if (!place) return;
    if (!land) {
      if (picked) picked(QString::fromUtf8(place));
    } else if (add) add(QString::fromUtf8(place), e->modifiers() & Qt::ShiftModifier);
  }
};

/* the map's tools in rows, wrapped to its width; widgets added with `joined` sit against the one before */
class Flow : public QLayout {
  QList<QLayoutItem *> items;
  QSet<QWidget *> linked;
  int place(const QRect &r, bool move) const {
    const bool rtl = parentWidget() && parentWidget()->layoutDirection() == Qt::RightToLeft;
    int x = 0, y = 0, row = 0;
    for (int i = 0; i < items.size(); i++) {
      const QSize size = items[i]->sizeHint();
      int gap = i && !linked.contains(items[i]->widget()) ? 8 : 0;
      // a linked group wraps as one
      int group = size.width();
      for (int j = i + 1; j < items.size() && linked.contains(items[j]->widget()); j++) group += items[j]->sizeHint().width();
      if (x && !linked.contains(items[i]->widget()) && x + gap + group > r.width()) x = 0, y += row + 6, gap = 0;
      x += gap;
      if (move) items[i]->setGeometry(QRect(QPoint(rtl ? r.right() + 1 - x - size.width() : r.x() + x, r.y() + y), size));
      x += size.width();
      row = qMax(row, size.height());
    }
    return y + row;
  }

public:
  ~Flow() override {
    while (auto *i = takeAt(0)) delete i;
  }
  void add(QWidget *w, bool joined) {
    if (joined) linked.insert(w);
    addWidget(w);
  }
  void addItem(QLayoutItem *i) override { items.append(i); }
  int count() const override { return items.size(); }
  QLayoutItem *itemAt(int i) const override { return items.value(i); }
  QLayoutItem *takeAt(int i) override { return i >= 0 && i < items.size() ? items.takeAt(i) : nullptr; }
  bool hasHeightForWidth() const override { return true; }
  int heightForWidth(int w) const override { return place(QRect(0, 0, w, 0), false); }
  QSize minimumSize() const override {
    QSize s;
    for (auto *i : items) s = s.expandedTo(i->minimumSize());
    return s;
  }
  QSize sizeHint() const override { return minimumSize(); }
  void setGeometry(const QRect &r) override {
    QLayout::setGeometry(r);
    place(r, true);
  }
};

/* ── the drawn pieces ── */
static QColor colourOf(const QString &hex) {
  double r, g, b;
  map_colour(hex.toUtf8().constData(), &r, &g, &b);
  return QColor::fromRgbF(float(r), float(g), float(b));
}

/** the seat bar: a segment a party, the majority line and, under it, what the line means */
class SeatBar : public QWidget {
public:
  struct Part { QColor colour; double seats; QString label; };
  QList<Part> parts;
  double total = 1, majority = 0;
  QString note;
  SeatBar(JsonObject *s, const char *segments, double total_, double majority_, const QString &note_, const QString &name)
      : total(qMax(1.0, total_)), majority(majority_), note(note_) {
    JsonArray *a = arr(s, segments);
    for (guint i = 0; i < len(a); i++) parts.append({ colourOf(str(at(a, i), "color")), num(at(a, i), "seats"), str(at(a, i), "label") });
    setAccessibleName(name);
    setFixedHeight(note.isEmpty() ? 16 : 58);
  }

protected:
  void paintEvent(QPaintEvent *) override {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    const bool labelled = !note.isEmpty(), back = layoutDirection() == Qt::RightToLeft;
    const double top = labelled ? 18 : 2, high = labelled ? 22 : 12;
    auto x = [&](double seats) { return back ? width() - width() * seats / total : width() * seats / total; };
    QPainterPath round;
    round.addRoundedRect(QRectF(0, top, width(), high), high / 2, high / 2);
    QColor trough = palette().color(QPalette::Text);
    trough.setAlphaF(0.12);
    p.fillPath(round, trough);
    p.save();
    p.setClipPath(round);
    double done = 0, clear = 0;
    QFont f = font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * 0.9);
    for (const Part &part : parts) {
      p.fillRect(QRectF(QPointF(x(done), top), QPointF(x(done + part.seats), top + high)).normalized(), part.colour);
      done += part.seats;
      p.setPen(palette().color(QPalette::Window));
      p.drawLine(QPointF(x(done), top), QPointF(x(done), top + high));
    }
    p.restore();
    p.setFont(f);
    p.setPen(palette().color(QPalette::Text));
    done = 0;
    const QFontMetricsF m(f);
    for (const Part &part : parts) { // a name over each segment with room for one
      const double from = width() * done / total, wide = m.horizontalAdvance(part.label);
      done += part.seats;
      if (!labelled || part.label.isEmpty() || from < clear || from + wide > width()) continue;
      p.drawText(QPointF(back ? width() - from - wide : from, 13), part.label);
      clear = from + wide + 8;
    }
    if (majority > 0) {
      p.setPen(QPen(palette().color(QPalette::Text), 1.5));
      p.drawLine(QPointF(x(majority), top - 3), QPointF(x(majority), top + high + 3));
      if (labelled) {
        const double wide = m.horizontalAdvance(note);
        p.setPen(palette().color(QPalette::PlaceholderText));
        p.drawText(QPointF(qBound(0.0, x(majority), width() - wide), top + high + 16), note);
      }
    }
  }
};

class Hemicycle : public QWidget {
public:
  QList<QPointF> dots;
  QList<int> party;
  QList<QColor> colours;
  double dot = 0.01;
  QString total, label;
  Hemicycle(JsonObject *h) {
    JsonArray *a = arr(h, "dots"), *c = arr(h, "colors");
    for (guint i = 0; i < len(c); i++) colours << colourOf(QString::fromUtf8(json_array_get_string_element(c, i)));
    for (guint i = 0; i < len(a); i++) {
      JsonArray *d = json_array_get_array_element(a, i);
      dots << QPointF(element(d, 0), element(d, 1));
      party << int(element(d, 2));
    }
    dot = num(h, "dot");
    total = str(h, "total");
    label = str(h, "label");
    setMinimumSize(300, 230);
    setAccessibleName(label + " " + total);
  }

protected:
  void paintEvent(QPaintEvent *) override {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    const double r = qMin((width() - 8) / (2.0 + 2 * dot), (height() - 30) / (1.0 + 2 * dot));
    const QPointF foot(width() / 2.0, (height() + r) / 2 + 8);
    QColor empty_ = palette().color(QPalette::Text);
    empty_.setAlphaF(0.15);
    p.setPen(Qt::NoPen);
    for (int i = 0; i < dots.size(); i++) {
      p.setBrush(party[i] >= 0 && party[i] < colours.size() ? colours[party[i]] : empty_);
      p.drawEllipse(QPointF(foot.x() + dots[i].x() * r, foot.y() - dots[i].y() * r), qMax(1.0, dot * r), qMax(1.0, dot * r));
    }
    p.setPen(QPen(palette().color(QPalette::Text), 1, Qt::DashLine));
    p.drawLine(QPointF(foot.x(), foot.y() - r - 6), QPointF(foot.x(), foot.y() - r * 0.45));
    QFont f = font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * 0.85);
    p.setFont(f);
    p.setPen(palette().color(QPalette::Text));
    p.drawText(QRectF(0, foot.y() - r - 26, width(), 18), Qt::AlignCenter, label);
    f.setPointSizeF(font().pointSizeF() * 1.9);
    p.setFont(f);
    p.drawText(QRectF(0, foot.y() - 34, width(), 36), Qt::AlignCenter, total);
  }
};

/* Scrolling the page mustn't move a slider or a list it passes over. */
class NoWheel : public QObject {
  bool eventFilter(QObject *, QEvent *e) override {
    if (e->type() != QEvent::Wheel) return false;
    e->ignore();
    return true; // (the scroll area gets it instead)
  }
};

/* ── the window ── */
static bool web_look = true; // Breeze, or nothing themes Qt: else every widget is left to the theme

/* The intro film over the whole window: the picture (intro.c paints the words on it), with Skip and sound. */
class IntroView : public QWidget {
  Intro *film;
  QTimer timer;
  QPushButton *play = new QPushButton(this), *sound = new QPushButton(this), *skip = new QPushButton(this);

public:
  std::function<void()> done;
  IntroView(Intro *f, QWidget *parent) : QWidget(parent), film(f) {
    setAttribute(Qt::WA_OpaquePaintEvent);
    play->setText(QString::fromUtf8(intro_word(film, "play")));
    skip->setText(QString::fromUtf8(intro_word(film, "skip")));
    sound->setIcon(QIcon::fromTheme("audio-volume-high", style()->standardIcon(QStyle::SP_MediaVolume)));
    sound->setToolTip(QString::fromUtf8(intro_word(film, "sound")));
    sound->setAccessibleName(sound->toolTip());
    auto *all = new QVBoxLayout(this);
    auto *keys = new QHBoxLayout;
    keys->addStretch(1);
    for (QPushButton *b : { play, sound, skip }) keys->addWidget(b);
    all->addStretch(1);
    all->addLayout(keys);
    play->setVisible(intro_held(film));
    sound->setVisible(!intro_held(film));
    connect(play, &QPushButton::clicked, this, [this] {
      intro_play(film);
      play->hide();
      sound->show();
      skip->setFocus();
    });
    connect(sound, &QPushButton::clicked, this, [this] {
      intro_mute(film, !intro_muted(film));
      sound->setIcon(QIcon::fromTheme(intro_muted(film) ? "audio-volume-muted" : "audio-volume-high", style()->standardIcon(intro_muted(film) ? QStyle::SP_MediaVolumeMuted : QStyle::SP_MediaVolume)));
    });
    connect(skip, &QPushButton::clicked, this, [this] { done(); });
    connect(&timer, &QTimer::timeout, this, [this] {
      if (intro_step(film)) update();
      if (intro_over(film)) done();
    });
    timer.start(8);
  }
  ~IntroView() override { intro_free(film); }
  void focusSkip() { skip->setFocus(); }

protected:
  void paintEvent(QPaintEvent *) override {
    QPainter p(this);
    p.fillRect(rect(), QColor(0x0d, 0x00, 0x1f));
    cairo_surface_t *pic = intro_picture(film);
    if (!pic) return;
    cairo_surface_flush(pic);
    const QImage image(cairo_image_surface_get_data(pic), INTRO_W, INTRO_H, cairo_image_surface_get_stride(pic), QImage::Format_RGB32);
    const QSize fit = QSize(INTRO_W, INTRO_H).scaled(size(), Qt::KeepAspectRatio);
    p.setRenderHint(QPainter::SmoothPixmapTransform);
    p.drawImage(QRect(QPoint((width() - fit.width()) / 2, (height() - fit.height()) / 2), fit), image);
  }
  bool focusNextPrevChild(bool next) override { // Tab stays on the film's buttons
    QList<QPushButton *> all;
    for (QPushButton *b : { play, sound, skip })
      if (!b->isHidden()) all << b;
    const int at = all.indexOf(static_cast<QPushButton *>(QApplication::focusWidget()));
    all[(at + (next ? 1 : all.size() - 1)) % all.size()]->setFocus(Qt::TabFocusReason);
    return true;
  }
  void keyPressEvent(QKeyEvent *e) override {
    if (e->key() == Qt::Key_Escape) done();
  }
};

class Window : public QMainWindow {
  NoWheel noWheel;
  Engine *ea;
  MapCache *cache;
  World *world = nullptr;
  MapView *view = new MapView;
  QStackedWidget *stack = new QStackedWidget;
  QToolBar *bar = nullptr;

  // the editor's pieces, which outlive the arrangement holding them
  QWidget *editor = new QWidget, *main_ = nullptr, *finding = new QWidget, *mapsec = new QWidget, *mapcard = new QFrame;
  QLabel *headline = new QLabel, *sub = new QLabel;
  QHBoxLayout *winner = nullptr;
  QVBoxLayout *seatbar = new QVBoxLayout, *buttons = new QVBoxLayout, *maptools = new QVBoxLayout, *asideBox = nullptr, *lowerBox = nullptr;
  QWidget *aside = new QWidget, *lower = new QWidget, *zooms = nullptr;
  QScrollArea *side = nullptr, *top = nullptr, *tilesArea = nullptr;
  QWidget *settingsHost = nullptr, *partiesHost = nullptr;

  // the start screen
  QWidget *start = new QWidget, *prefsPage = new QWidget, *cardsHost = nullptr, *heroHost = nullptr;
  QListWidget *mapList = nullptr;
  QLineEdit *search = nullptr;
  QString choice = "weekly"; // the first of the maps: it has a page of its own
  QTimer *cardTimer = new QTimer(this); // asks for Weekly Elections' card again
  QByteArray card_;                     // the card as drawn
  int cardColumns = 0;
  QHash<QString, QPixmap> pictures;

  Layout layout_ = LAY_MAC;
  bool themed = true, hidden_ = false, pending = false, canvassOpen = false, modelOpen = false;
  QString open, page, back, from = "editor";
  int tab = 0;
  QPointer<QTabWidget> tabs;
  QPointer<QDialog> dialog;

  QWidget *panel = new QWidget, *prompt = new QWidget;
  QLabel *panelTitle = new QLabel, *log = new QLabel;
  QPushButton *panelBack = new QPushButton;
  QVBoxLayout *items = nullptr;
  struct Slot { QByteArray json; QWidget *w; };
  QList<Slot> slots_;
  QTimer *tick = new QTimer(this), *redraw = new QTimer(this);
  QLineEdit *entry = new QLineEdit;
  char *data = engine_find_data(); // the app's resources
  IntroView *intro = nullptr;

  QString tr_(const char *key) const { return take(engine_call(ea, "t", key, NULL)); }
  QString fmt(const char *how, double v, int digits) const { return take(engine_format(ea, how, v, digits)); }
  QByteArray prefs; // EA.prefs() as last read
  // the language and layout chosen in Preferences; true if anything changed
  bool readPrefs() {
    const QByteArray now = take(engine_call(ea, "prefs", NULL)).toUtf8();
    if (now == prefs) return false;
    prefs = now;
    const QJsonObject p = QJsonDocument::fromJson(now).object();
    world_read_prefs(world, now.constData());
    layout_ = LAY_MAC; // ("theme", the default, is the window's own: the sidebar and the page)
    themed = p["layout"].toString() == "theme";
    for (int i = 0; i < LAYS; i++)
      if (p["layout"].toString() == LAY_ID[i]) layout_ = Layout(i);
    QGuiApplication::setLayoutDirection(p["rtl"].toBool() ? Qt::RightToLeft : Qt::LeftToRight);
    pictures.clear();
    return true;
  }

  // after the signal that asked has finished with its widget
  void changed() {
    if (pending) return;
    pending = true;
    QTimer::singleShot(0, this, [this] {
      pending = false;
      refresh();
    });
  }
  void act(const QByteArray &type, const QString &value = QString()) {
    if (intro) return; // the film is up
    engine_act(ea, type.constData(), value.isNull() ? nullptr : value.toUtf8().constData());
    changed();
  }

  /* ── small pieces ── */
  static QLabel *label(const QString &text, bool quiet = false) {
    auto *l = new QLabel(text);
    l->setWordWrap(true);
    l->setTextFormat(Qt::PlainText);
    if (quiet) l->setForegroundRole(QPalette::PlaceholderText);
    return l;
  }
  static QLabel *heading(const QString &text, double size = 1.0) {
    auto *l = label(text);
    QFont f = l->font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * size);
    l->setFont(f);
    return l;
  }
  // one line, cut to fit
  static QLabel *cut(const QString &text) {
    auto *l = new QLabel(text);
    l->setTextFormat(Qt::PlainText);
    l->setMinimumWidth(1);
    l->setSizePolicy(QSizePolicy::Ignored, QSizePolicy::Preferred);
    l->setToolTip(text);
    return l;
  }
  static QFrame *card(QBoxLayout **inside) {
    auto *f = new QFrame;
    f->setObjectName("card");
    if (!web_look) f->setFrameShape(QFrame::StyledPanel);
    *inside = new QVBoxLayout(f);
    (*inside)->setContentsMargins(12, 12, 12, 12);
    return f;
  }
  static QPixmap swatch(const QString &hex) {
    QPixmap p(10, 10);
    p.fill(colourOf(hex));
    return p;
  }
  // a face in a circle, or a party's one-colour symbol in white on its colour (core.ts, picture)
  QPixmap portrait(JsonObject *pic, int size, bool ringed = false) {
    const QString src = str(pic, "src");
    QImage image;
    if (src.startsWith("data:")) image.loadFromData(QByteArray::fromBase64(src.mid(src.indexOf(',') + 1).toLatin1()));
    else if (!src.isEmpty()) image.load(QString::fromUtf8(data) + "/data/" + src);
    const qreal dpr = devicePixelRatioF();
    QPixmap out(QSize(size, size) * dpr);
    out.setDevicePixelRatio(dpr);
    out.fill(Qt::transparent);
    QPainter p(&out);
    p.setRenderHints(QPainter::Antialiasing | QPainter::SmoothPixmapTransform);
    if (ringed) { // white, then the party's colour, round the face: it stands on a map
      const qreal ring = qMax(1.5, size * 0.06);
      p.setPen(Qt::NoPen);
      p.setBrush(Qt::white);
      p.drawEllipse(QRectF(0, 0, size, size));
      p.setBrush(colourOf(str(pic, "color")));
      p.drawEllipse(QRectF(0, 0, size, size).adjusted(ring * 0.6, ring * 0.6, -ring * 0.6, -ring * 0.6));
      const int inner = qRound(size - ring * 3.2);
      p.drawPixmap(QPointF((size - inner) / 2.0, (size - inner) / 2.0), portrait(pic, inner));
      return out;
    }
    QPainterPath round;
    round.addEllipse(0, 0, size, size);
    p.setClipPath(round);
    p.fillRect(0, 0, size, size, colourOf(str(pic, "color")));
    if (!image.isNull() && json_object_get_boolean_member(pic, "face")) {
      const qreal k = qMax(qreal(size) / image.width(), qreal(size) / image.height());
      // a little high: the face is
      p.drawImage(QRectF((size - image.width() * k) / 2, (size - image.height() * k) / 4, image.width() * k, image.height() * k), image);
    } else if (!image.isNull()) {
      QImage white = image.convertToFormat(QImage::Format_ARGB32_Premultiplied);
      QPainter tint(&white);
      tint.setCompositionMode(QPainter::CompositionMode_SourceIn);
      tint.fillRect(white.rect(), Qt::white);
      tint.end();
      const qreal k = qMin(size * 0.72 / image.width(), size * 0.72 / image.height());
      p.drawImage(QRectF((size - image.width() * k) / 2, (size - image.height() * k) / 2, image.width() * k, image.height() * k), white);
    } else {
      QFont f = font();
      f.setBold(true);
      f.setPixelSize(qMax(8, size * 3 / 10));
      p.setFont(f);
      p.setPen(Qt::white);
      p.drawText(QRect(0, 0, size, size), Qt::AlignCenter, str(pic, "text"));
    }
    return out;
  }
  // the picture `member` holds, else nothing
  QLabel *face(JsonObject *o, const char *member, int size) {
    if (!o || !json_object_has_member(o, member)) return nullptr;
    JsonNode *n = json_object_get_member(o, member);
    if (!JSON_NODE_HOLDS_OBJECT(n)) return nullptr;
    auto *l = new QLabel;
    l->setPixmap(portrait(json_node_get_object(n), size));
    l->setFixedSize(size, size);
    return l;
  }
  static QLabel *mark(const QString &hex) {
    auto *l = new QLabel;
    l->setPixmap(swatch(hex));
    l->setFixedWidth(12);
    return l;
  }
  static void drop(QWidget *w) {
    w->hide(); // now: it would hold its place until deleted
    w->setParent(nullptr);
    w->deleteLater();
  }
  static void clear(QLayout *l) {
    while (QLayoutItem *item = l->takeAt(0)) {
      if (item->widget()) drop(item->widget());
      else if (item->layout()) clear(item->layout());
      delete item;
    }
  }
  static QVBoxLayout *bare(QWidget *w, int spacing = 6) {
    auto *col = new QVBoxLayout(w);
    col->setContentsMargins(0, 0, 0, 0);
    col->setSpacing(spacing);
    return col;
  }
  static QScrollArea *scrolled() {
    auto *s = new QScrollArea;
    s->setWidgetResizable(true);
    s->setFrameShape(QFrame::NoFrame);
    return s;
  }
  QPushButton *button(const QString &text, const std::function<void()> &then) {
    auto *b = new QPushButton(text);
    connect(b, &QPushButton::clicked, this, then);
    return b;
  }
  QPushButton *pageLink(const QString &text, const QString &to) { return button(text, [this, to] { openPage(to); }); }
  static QHBoxLayout *flush(QWidget *w) { // widgets side by side, not stretched
    auto *line = new QHBoxLayout;
    line->addWidget(w);
    line->addStretch(1);
    return line;
  }

  /* ── the sidebar, from EA.ballot() and EA.parties() ── */
  QWidget *slider(double min, double max, double step, double value, const QString &name, int wait, const std::function<void(double)> &then) {
    auto *s = new QSlider(Qt::Horizontal);
    s->installEventFilter(&noWheel);
    s->setFocusPolicy(Qt::StrongFocus);
    s->setRange(0, qRound((max - min) / step));
    s->setValue(qRound((value - min) / step));
    s->setAccessibleName(name);
    auto *rest = new QTimer(s); // act once the hand rests
    rest->setSingleShot(true);
    rest->setInterval(wait);
    connect(s, &QSlider::valueChanged, rest, qOverload<>(&QTimer::start));
    connect(rest, &QTimer::timeout, this, [s, min, step, then] { then(min + s->value() * step); });
    return s;
  }
  QComboBox *combo(JsonArray *options, const QString &value, const char *key, const QString &name) {
    auto *d = new QComboBox;
    d->installEventFilter(&noWheel);
    d->setFocusPolicy(Qt::StrongFocus);
    d->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    d->setMinimumContentsLength(12);
    d->setAccessibleName(name);
    for (guint i = 0; i < len(options); i++) d->addItem(str(at(options, i), "label"), str(at(options, i), key));
    d->setCurrentIndex(d->findData(value));
    return d;
  }
  QWidget *control(JsonObject *ctl, JsonObject *sec) {
    const QString kind = str(ctl, "kind"), text = str(ctl, "label");
    const QByteArray action = str(ctl, "action").toUtf8();
    const QString name = text.isEmpty() ? str(sec, "title") : text;
    if (kind == "note") return nullptr;
    if (kind == "toggle") {
      auto *b = new QCheckBox(text);
      b->setChecked(json_object_get_boolean_member(ctl, "value"));
      connect(b, &QCheckBox::toggled, this, [this, action](bool on) {
        engine_act_bool(ea, action.constData(), on);
        changed();
      });
      return b;
    }
    auto *box = new QWidget;
    auto *col = bare(box, 4);
    // which places vote: the map's name, and the start screen's maps
    if (action == "map") {
      JsonArray *options = arr(ctl, "options");
      auto *line = new QHBoxLayout;
      for (guint i = 0; i < len(options); i++)
        if (str(at(options, i), "value") == str(ctl, "value")) line->addWidget(heading(str(at(options, i), "label")), 1);
      line->addWidget(button(tr_("menu.choose"), [this] { showView("start"); }));
      col->addLayout(line);
      return box;
    }
    if (!text.isEmpty() && kind != "slider") col->addWidget(label(text, true));
    // (a ribbon has no room for long lists of radios: those are dropdowns there)
    const bool listed = layout_ != LAY_RIBBON || (arr(ctl, "options") && len(arr(ctl, "options")) <= 3);
    if ((kind == "choice" || action == "voting") && listed) { // a radio an answer; short ones two to a row
      JsonArray *options = arr(ctl, "options");
      int longest = 0;
      for (guint i = 0; i < len(options); i++) longest = qMax(longest, int(str(at(options, i), "label").size()));
      const int columns = len(options) > 3 && longest <= 12 ? 2 : 1;
      auto *grid = new QGridLayout;
      grid->setSpacing(1);
      for (guint i = 0; i < len(options); i++) {
        JsonObject *o = at(options, i);
        auto *r = new QRadioButton(str(o, "label"));
        r->setToolTip(str(o, "desc"));
        r->setChecked(str(o, "value") == str(ctl, "value"));
        const QString value = str(o, "value");
        connect(r, &QRadioButton::toggled, this, [this, action, value](bool on) {
          if (on) act(action, value);
        });
        grid->addWidget(r, int(i) / columns, int(i) % columns);
      }
      col->addLayout(grid);
      return box;
    }
    if (kind == "slider") {
      if (!text.isEmpty() && text != str(sec, "title")) col->addWidget(label(text, true));
      auto *line = new QHBoxLayout;
      line->addWidget(slider(num(ctl, "min"), num(ctl, "max"), num(ctl, "step"), num(ctl, "value"), name, 250, [this, action](double v) {
        engine_act_number(ea, action.constData(), v);
        changed();
      }), 1);
      line->addWidget(new QLabel(str(ctl, "display")));
      col->addLayout(line);
      return box;
    }
    if (kind == "segmented") {
      auto *line = new QHBoxLayout;
      line->setSpacing(0);
      JsonArray *options = arr(ctl, "options");
      for (guint i = 0; i < len(options); i++) {
        const QString value = str(at(options, i), "value");
        auto *b = button(str(at(options, i), "label"), [this, action, value] { act(action, value); });
        b->setCheckable(true);
        b->setChecked(value == str(ctl, "value"));
        line->addWidget(b, 1);
      }
      col->addLayout(line);
      return box;
    }
    auto *d = combo(arr(ctl, "options"), str(ctl, "value"), "value", name);
    connect(d, &QComboBox::activated, this, [this, action, d](int i) { act(action, d->itemData(i).toString()); });
    if (layout_ == LAY_RIBBON) d->setMinimumWidth(230);
    col->addWidget(d);
    return box;
  }

  // the sections: down the sidebar, side by side across the top, or as tabs (the ribbon)
  void fillSettings() {
    if (tabs) tab = tabs->currentIndex();
    clear(settingsHost->layout());
    Json ballot(ea, "ballot");
    JsonArray *sections = ballot.array();
    const bool ribbon = layout_ == LAY_RIBBON, across = layout_ == LAY_CLASSIC;
    auto *all = static_cast<QBoxLayout *>(settingsHost->layout());
    all->setDirection(across ? QBoxLayout::LeftToRight : QBoxLayout::TopToBottom);
    if (ribbon) {
      tabs = new QTabWidget;
      all->addWidget(tabs);
    } else if (!across) {
      all->addWidget(heading(tr_("ballot.top"), 1.25));
    }
    for (guint i = 0; sections && i < len(sections); i++) {
      JsonObject *sec = at(sections, i);
      auto *box = new QWidget;
      auto *col = new QBoxLayout(ribbon ? QBoxLayout::LeftToRight : QBoxLayout::TopToBottom, box);
      col->setContentsMargins(ribbon ? 8 : 0, ribbon ? 6 : 8, ribbon ? 8 : 0, ribbon ? 6 : 0);
      if (!ribbon) col->addWidget(heading(str(sec, "title")));
      JsonArray *cs = arr(sec, "controls");
      for (guint c = 0; c < len(cs); c++)
        if (QWidget *w = control(at(cs, c), sec)) col->addWidget(w, 0, ribbon ? Qt::AlignTop : Qt::Alignment());
      if (ribbon || across) col->addStretch(1);
      if (ribbon) tabs->addTab(box, str(sec, "caption"));
      else {
        if (across) box->setFixedWidth(240);
        all->addWidget(box, 0, across ? Qt::AlignTop : Qt::Alignment());
      }
    }
    if (ribbon) tabs->setCurrentIndex(tab);
    if (across) all->addStretch(1);
    // (shown now, not at the next event: the row across the top is measured right after, and hidden widgets count for nothing)
    for (int i = 0; i < all->count(); i++)
      if (QWidget *w = all->itemAt(i)->widget()) w->show();
    all->activate();
  }

  // parties on the ballot: the slate, then each party with its switch, seats and swing
  void fillParties(JsonObject *r) {
    clear(partiesHost->layout());
    auto *host = static_cast<QVBoxLayout *>(partiesHost->layout());
    Json root(ea, "parties");
    JsonObject *m = root.object();
    if (!m) return;
    host->addWidget(heading(tr_("parties.q")));
    auto *slate = combo(arr(m, "templates"), str(m, "template"), "id", tr_("tab.parties"));
    connect(slate, &QComboBox::activated, this, [this, slate](int i) { act("template", slate->itemData(i).toString()); });
    host->addWidget(slate);
    JsonArray *ps = arr(m, "parties");
    for (guint i = 0; i < len(ps); i++) {
      JsonObject *p = at(ps, i);
      const bool on = json_object_get_boolean_member(p, "onBallot");
      const QString id = str(p, "id"), name = str(p, "name");
      QBoxLayout *item;
      host->addWidget(card(&item));
      item->setContentsMargins(8, 6, 8, 6);
      auto *head = new QHBoxLayout;
      auto *sw = new QCheckBox;
      sw->setChecked(on);
      sw->setAccessibleName(name);
      connect(sw, &QCheckBox::toggled, this, [this, id] {
        sendAction("ballot", id, nullptr);
      });
      head->addWidget(sw);
      head->addWidget(mark(str(p, "color")));
      auto *names = new QVBoxLayout;
      names->setSpacing(0);
      names->addWidget(cut(name));
      JsonArray *q = r ? arr(r, "parties") : nullptr;
      for (guint j = 0; q && on && j < len(q); j++) {
        JsonObject *x = at(q, j);
        if (str(x, "id") != id) continue;
        const QString share = fmt("pct", num(x, "vote"), 1);
        auto *l = cut(num(x, "votes") > 0 ? fmt("fmt", num(x, "votes"), 0) + " · " + share : share);
        l->setForegroundRole(QPalette::PlaceholderText);
        QFont f = l->font();
        f.setPointSizeF(f.pointSizeF() * 0.85);
        l->setFont(f);
        names->addWidget(l);
      }
      head->addLayout(names, 1);
      if (on) head->addWidget(new QLabel(fmt("fmt", num(p, "seats"), 0)));
      auto *more = pageLink("›", "party:" + id);
      more->setFlat(true);
      more->setFixedWidth(28);
      more->setAccessibleName(name);
      head->addWidget(more);
      item->addLayout(head);
      if (!on) continue;
      auto *swing = new QHBoxLayout;
      const double now = num(p, "swing");
      for (int step = -1; step <= 1; step += 2) {
        auto *b = button(step < 0 ? "−" : "+", [this, id, now, step] { sendAction("swing", id, json_node_init_double(json_node_alloc(), now + step * 0.5)); });
        b->setFixedWidth(32);
        b->setAccessibleName(name);
        swing->addWidget(b);
        if (step < 0)
          swing->addWidget(slider(-20, 20, 0.5, now, name, 250, [this, id](double v) { sendAction("swing", id, json_node_init_double(json_node_alloc(), v)); }), 1);
      }
      auto *shown = new QLabel(fmt("signed", now, 1));
      shown->setMinimumWidth(40);
      shown->setAlignment(Qt::AlignRight | Qt::AlignVCenter);
      swing->addWidget(shown);
      item->addLayout(swing);
    }
    host->addWidget(pageLink(tr_("parties.add"), "parties"));
  }
  // an action the engine takes with a party named; takes the value
  void sendAction(const char *type, const QString &party, JsonNode *value) {
    JsonObject *args = json_object_new(), *o = json_object_new();
    json_object_set_string_member(args, "party", party.toUtf8().constData());
    json_object_set_string_member(o, "action", type);
    json_object_set_object_member(o, "args", args);
    JsonNode *answer = engine_page_act(ea, o, value);
    if (answer) json_node_unref(answer);
    json_object_unref(o);
    changed();
  }

  /* ── the results ── */
  QWidget *twoLines(const QString &first, const QString &second, bool right) {
    auto *w = new QWidget;
    auto *col = bare(w, 0);
    auto *a = right ? new QLabel(first) : cut(first), *b = right ? new QLabel(second) : cut(second);
    QFont f = a->font();
    f.setBold(true);
    a->setFont(f);
    f.setBold(false);
    f.setPointSizeF(f.pointSizeF() * 0.85);
    b->setFont(f);
    b->setForegroundRole(QPalette::PlaceholderText);
    for (QLabel *l : { a, b }) {
      if (right) l->setAlignment(Qt::AlignRight);
      col->addWidget(l);
    }
    if (second.isEmpty()) b->hide();
    return w;
  }
  // a whole line that opens its place
  QPushButton *placeButton(const QString &place, const QString &name, QHBoxLayout *line) {
    auto *b = button(QString(), [this, place] {
      open = place;
      changed();
    });
    b->setFlat(true);
    b->setAccessibleName(name);
    line->setContentsMargins(4, 4, 4, 4);
    b->setLayout(line);
    b->setMinimumHeight(line->sizeHint().height());
    return b;
  }
  void fillClosest(JsonObject *s) {
    QBoxLayout *col;
    asideBox->addWidget(card(&col));
    col->setSpacing(2);
    col->addWidget(heading(str(s, "closestTitle"), 1.2));
    JsonArray *close = arr(s, "closest");
    for (guint i = 0; i < len(close); i++) {
      JsonObject *x = at(close, i);
      auto *line = new QHBoxLayout;
      line->addWidget(mark(str(x, "color")), 0, Qt::AlignTop);
      line->addWidget(twoLines(str(x, "name"), str(x, "line"), false), 1);
      line->addWidget(twoLines(str(x, "lead"), str(x, "votes"), true));
      line->addWidget(new QLabel("›"));
      col->addWidget(placeButton(str(x, "place"), str(x, "name") + " " + str(x, "lead"), line));
    }
  }
  bool fillPlace(JsonObject *r) {
    Json one(ea, "place", open.toUtf8().constData());
    JsonObject *p = one.object();
    if (!p) {
      open.clear();
      return false;
    }
    JsonArray *parties = arr(r, "parties"), *shares = arr(p, "shares"), *seats = arr(p, "seats"), *ds = arr(p, "districts");
    QBoxLayout *col;
    asideBox->addWidget(card(&col));
    auto *head = new QHBoxLayout;
    head->addWidget(heading(str(p, "name"), 1.2), 1);
    auto *close = button("✕", [this] {
      open.clear();
      changed();
    });
    close->setFlat(true);
    close->setFixedWidth(28);
    close->setAccessibleName(tr_("mac.close"));
    close->setToolTip(tr_("mac.close"));
    head->addWidget(close);
    col->addLayout(head);
    auto row = [&](const QString &colour, const QString &name, const QStringList &figures) {
      auto *line = new QHBoxLayout;
      line->addWidget(mark(colour));
      line->addWidget(cut(name), 1);
      for (const QString &f : figures) line->addWidget(new QLabel(f));
      col->addLayout(line);
    };
    for (guint j = 0; j < len(parties); j++) {
      if (element(shares, j) <= 0.05) continue;
      QStringList figures{ fmt("pct", element(shares, j), 1) };
      if (element(seats, j) > 0) figures << fmt("num", element(seats, j), 0);
      row(str(at(parties, j), "color"), str(at(parties, j), "name"), figures);
    }
    for (guint i = 0; len(ds) > 1 && i < len(ds); i++) {
      JsonObject *d = at(ds, i);
      const int w = int(num(d, "winner"));
      if (w < 0) continue;
      QString dn = str(d, "name");
      if (dn.isEmpty()) dn = tr_("sp.district") + " " + QString::number(int(num(d, "n")));
      row(str(at(parties, w), "color"), dn, { str(at(parties, w), "short") + " +" + fmt("pct", num(d, "margin") * 100, 1) });
    }
    return true;
  }
  static void cell(QGridLayout *g, const QString &text, int col, int line, bool quiet = false, bool bold = false) {
    auto *l = new QLabel(text);
    l->setTextFormat(Qt::PlainText);
    l->setAlignment(col ? Qt::AlignRight | Qt::AlignVCenter : Qt::AlignLeft | Qt::AlignVCenter);
    if (quiet) l->setForegroundRole(QPalette::PlaceholderText);
    if (bold) {
      QFont f = l->font();
      f.setBold(true);
      l->setFont(f);
    }
    g->addWidget(l, line, col);
  }
  QWidget *fold(const QString &title, bool *keptOpen, const std::function<void(QVBoxLayout *)> &fill) {
    QBoxLayout *col;
    QFrame *f = card(&col);
    auto *head = new QToolButton;
    head->setText(title);
    head->setArrowType(*keptOpen ? Qt::DownArrow : Qt::RightArrow);
    head->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
    head->setAutoRaise(true);
    connect(head, &QToolButton::clicked, this, [this, keptOpen] {
      *keptOpen = !*keptOpen;
      changed();
    });
    col->addWidget(head);
    if (*keptOpen) {
      auto *inside = new QVBoxLayout;
      col->addLayout(inside);
      fill(inside);
    }
    return f;
  }
  // below the map: the tally and the chamber, who governs, coalitions, the canvass and the model's notes
  void fillLower(JsonObject *s) {
    auto *pair = new QHBoxLayout;
    pair->setSpacing(16);
    JsonObject *t = json_object_get_object_member(s, "tally");
    QBoxLayout *tally;
    pair->addWidget(card(&tally), 1);
    auto *g = new QGridLayout;
    g->setHorizontalSpacing(14);
    g->setVerticalSpacing(8);
    g->setColumnStretch(0, 1);
    JsonArray *head = arr(t, "head"), *rows = arr(t, "rows"), *figures = arr(t, "figures");
    for (guint i = 0; i < len(head); i++) cell(g, QString::fromUtf8(json_array_get_string_element(head, i)), int(i), 0, true);
    for (guint i = 0; i < len(rows); i++) {
      JsonObject *x = at(rows, i);
      auto *name = new QHBoxLayout;
      auto *pic = face(x, "pic", 24);
      name->addWidget(pic ? pic : mark(str(x, "color")));
      auto *who = cut(str(x, "name"));
      who->setMinimumWidth(90);
      name->addWidget(who, 1);
      g->addLayout(name, int(i) + 1, 0);
      JsonArray *cells = arr(x, "cells");
      for (guint c = 0; c < len(cells); c++) cell(g, QString::fromUtf8(json_array_get_string_element(cells, c)), int(c) + 1, int(i) + 1, false, c == 1);
    }
    tally->addLayout(g);
    auto *figs = new QHBoxLayout;
    figs->setSpacing(28);
    for (guint i = 0; i < len(figures); i++) {
      JsonObject *f = at(figures, i);
      auto *one = new QWidget;
      auto *col = bare(one, 0);
      col->addWidget(label(str(f, "label"), true));
      col->addWidget(heading(str(f, "value"), 1.6));
      one->setToolTip(str(f, "note"));
      figs->addWidget(one);
    }
    figs->addStretch(1);
    tally->addLayout(figs);
    tally->addStretch(1);
    QBoxLayout *chamber;
    pair->addWidget(card(&chamber), 1);
    chamber->addWidget(new Hemicycle(json_object_get_object_member(s, "hemicycle")));
    lowerBox->addLayout(pair);

    if (!json_object_get_null_member(s, "government")) {
      JsonObject *gov = json_object_get_object_member(s, "government");
      QBoxLayout *col;
      lowerBox->addWidget(card(&col));
      col->addWidget(heading(str(gov, "title"), 1.2));
      col->addWidget(label(str(gov, "text")));
      JsonArray *posts = arr(gov, "posts");
      for (guint i = 0; i < len(posts); i++) {
        JsonObject *x = at(posts, i);
        auto *line = new QHBoxLayout;
        line->addWidget(mark(str(x, "color")));
        line->addWidget(new QLabel(str(x, "name")));
        line->addWidget(heading(str(x, "posts")));
        line->addStretch(1);
        col->addLayout(line);
      }
      if (!str(gov, "talks").isEmpty()) col->addLayout(flush(pageLink(str(gov, "talks"), "talks")));
    }
    if (!json_object_get_null_member(s, "coalition")) {
      JsonObject *co = json_object_get_object_member(s, "coalition");
      QBoxLayout *col;
      QFrame *f = card(&col);
      lowerBox->addWidget(f);
      f->setToolTip(str(co, "note"));
      col->addWidget(heading(str(co, "title"), 1.2));
      auto *chips = new QGridLayout;
      JsonArray *cs = arr(co, "chips");
      for (guint i = 0; i < len(cs); i++) {
        JsonObject *x = at(cs, i);
        const QByteArray json = QString("{\"toggle\":\"%1\"}").arg(str(x, "id")).toUtf8(); // ids are letters and digits
        auto *b = button(str(x, "short") + "  " + str(x, "seats"), [this, json] { pick(json); });
        b->setIcon(swatch(str(x, "color")));
        b->setCheckable(true);
        b->setChecked(json_object_get_boolean_member(x, "on"));
        chips->addWidget(b, int(i) / 6, int(i) % 6);
      }
      chips->setColumnStretch(6, 1);
      col->addLayout(chips);
      col->addWidget(new SeatBar(co, "bar", num(s, "total"), num(s, "majority"), QString(), str(co, "verdict")));
      col->addWidget(label(str(co, "verdict")));
      if (!str(co, "spread").isEmpty()) col->addWidget(label(str(co, "spread"), true));
      if (!str(co, "clear").isEmpty()) col->addLayout(flush(button(str(co, "clear"), [this] { pick("{\"pick\":[]}"); })));
      JsonArray *suggest = arr(co, "suggest");
      if (len(suggest)) col->addWidget(heading(str(co, "suggestTitle")));
      for (guint i = 0; i < len(suggest); i++) {
        JsonObject *x = at(suggest, i);
        QStringList ids;
        JsonArray *a = arr(x, "ids");
        for (guint k = 0; k < len(a); k++) ids << "\"" + QString::fromUtf8(json_array_get_string_element(a, k)) + "\"";
        const QByteArray json = ("{\"pick\":[" + ids.join(",") + "]}").toUtf8();
        auto *b = button(str(x, "label"), [this, json] { pick(json); });
        b->setFlat(true);
        col->addLayout(flush(b));
      }
    }

    JsonObject *canvass = json_object_get_object_member(s, "canvass");
    lowerBox->addWidget(fold(str(canvass, "title"), &canvassOpen, [&](QVBoxLayout *in) {
      auto *grid = new QGridLayout;
      grid->setColumnStretch(0, 1);
      JsonArray *head = arr(canvass, "head"), *rows = arr(canvass, "rows");
      for (guint i = 0; i < len(head); i++) cell(grid, QString::fromUtf8(json_array_get_string_element(head, i)), int(i), 0, true);
      // (a world of places would be thousands of widgets: the first few hundred)
      for (guint i = 0; i < len(rows) && i < 300; i++) {
        JsonObject *x = at(rows, i);
        JsonArray *cells = arr(x, "cells");
        const QString place = str(x, "place"), name = QString::fromUtf8(json_array_get_string_element(cells, 0));
        auto *b = button(name, [this, place] {
          open = place;
          changed();
        });
        b->setFlat(true);
        if (web_look) b->setStyleSheet("text-align:left;padding:2px 4px;");
        grid->addWidget(b, int(i) + 1, 0);
        for (guint c = 1; c < len(cells); c++) cell(grid, QString::fromUtf8(json_array_get_string_element(cells, c)), int(c), int(i) + 1);
      }
      in->addLayout(grid);
    }));

    auto *tools = new QHBoxLayout;
    tools->addWidget(pageLink(tr_("ib.button"), "infobox"));
    tools->addWidget(pageLink(tr_("bd.button"), "borders"));
    tools->addStretch(1);
    lowerBox->addLayout(tools);

    JsonObject *model = json_object_get_object_member(s, "model");
    lowerBox->addWidget(fold(str(model, "title"), &modelOpen, [&](QVBoxLayout *in) {
      JsonArray *ps = arr(model, "paragraphs");
      for (guint i = 0; i < len(ps); i++) in->addWidget(label(str(at(ps, i), "head") + " " + str(at(ps, i), "text")));
    }));
    lowerBox->addStretch(1);
  }
  void pick(const QByteArray &json) {
    g_free(engine_call(ea, "coalition", json.constData(), NULL));
    changed();
  }
  // the headline, the bar and, unless only those move (a count in motion), the rest of the page
  void fillResults(JsonObject *r, JsonObject *s, bool all) {
    headline->setText(str(r, "headline"));
    sub->setText(str(r, "sub"));
    clear(winner);
    if (auto *pic = face(r, "winner", 72)) winner->addWidget(pic);
    clear(seatbar);
    seatbar->addWidget(new SeatBar(s, "bar", num(s, "total"), num(s, "majority"), str(s, "majorityText"), str(r, "headline")));
    if (!all) return;
    clear(buttons);
    auto *line = new QHBoxLayout;
    line->addWidget(pageLink(tr_("sim.button"), "simulate"));
    if (str(r, "chamberId") == "president") {
      line->addWidget(pageLink(tr_("tk.q"), "tickets"));
      line->addWidget(pageLink(tr_("nb.show"), "night"));
    }
    line->addStretch(1);
    buttons->addLayout(line);
    clear(asideBox);
    if (open.isEmpty() || !fillPlace(r)) fillClosest(s);
    asideBox->addStretch(1);
    clear(lowerBox);
    fillLower(s);
  }

  void savePref(const char *key, JsonNode *value) {
    JsonObject *item = json_object_new(), *args = json_object_new();
    json_object_set_string_member(args, "key", key);
    json_object_set_string_member(item, "action", "ui.pref");
    json_object_set_object_member(item, "args", args);
    JsonNode *out = engine_page_act(ea, item, value);
    if (out) json_node_unref(out);
    json_object_unref(item);
  }
  // under the map: its tools. See-through is the globe's. The borders editor has its own, beside it.
  void fillMapTools() {
    QWidget *focused = QApplication::focusWidget();
    const QString had = focused && mapcard->parentWidget()->isAncestorOf(focused) ? focused->objectName() : QString();
    clear(maptools);
    if (view->paint) return;
    Tools *t = world_tools(world);
    struct Tool { const char *key; bool on, joined; std::function<void(bool)> set; };
    const std::vector<Tool> tools = {
      { "view.flat", !t->globe, false, [this](bool) { savePref("mapView", json_node_init_string(json_node_alloc(), "flat")); } },
      { "view.globe", !!t->globe, true, [this](bool) { savePref("mapView", json_node_init_string(json_node_alloc(), "globe")); } },
      { "view.addLand", !!t->adding, false, [t](bool on) { t->adding = on; } },
      { "view.otherLand", !!t->other_land, false, [this](bool on) { savePref("otherLand", json_node_init_boolean(json_node_alloc(), on)); } },
      { "view.clear", !!t->see_through, false, [this](bool on) { savePref("clearMap", json_node_init_boolean(json_node_alloc(), on)); } },
      { "px.select", !!t->selecting, false, [this, t](bool on) {
          t->selecting = on;
          if (on) view->setFocus(Qt::OtherFocusReason);
        } },
      { "map.cities", !!t->cities, false, [t](bool on) { t->cities = on; } },
      { "map.towns", !!t->towns, true, [t](bool on) { t->towns = on; } },
      { "map.roads", !!t->roads, true, [t](bool on) { t->roads = on; } },
    };
    auto *host = new QWidget;
    auto *flow = new Flow;
    flow->setContentsMargins(0, 0, 0, 0);
    host->setLayout(flow);
    QPushButton *refocus = nullptr;
    for (const Tool &tool : tools) {
      const bool view_ = !strcmp(tool.key, "view.flat") || !strcmp(tool.key, "view.globe");
      if (!strcmp(tool.key, "view.clear") && !t->globe) continue;
      auto *b = new QPushButton(tr_(tool.key));
      b->setObjectName(tool.key);
      b->setCheckable(true);
      b->setChecked(tool.on);
      b->setAutoDefault(false);
      auto set = tool.set;
      connect(b, &QPushButton::clicked, this, [this, b, set, view_](bool on) {
        if (view_ && !on) return b->setChecked(true);
        set(on);
        changed();
      });
      flow->add(b, tool.joined);
      if (tool.key == had) refocus = b;
    }
    maptools->addWidget(host);
    if (refocus && !t->selecting) refocus->setFocus(Qt::OtherFocusReason);
  }
  // Neo: a tile a party across the top
  void fillTiles(JsonObject *r) {
    auto *host = new QWidget;
    auto *line = new QHBoxLayout(host);
    line->setContentsMargins(12, 8, 12, 0);
    JsonArray *parties = r ? arr(r, "parties") : nullptr;
    int n = 0;
    for (guint j = 0; parties && j < len(parties) && n < 8; j++) {
      JsonObject *p = at(parties, j);
      if (!json_object_get_boolean_member(p, "onBallot") || num(p, "seats") == 0) continue;
      QBoxLayout *col;
      line->addWidget(card(&col), 1);
      auto *name = new QHBoxLayout;
      auto *pic = face(p, "pic", 28);
      name->addWidget(pic ? pic : mark(str(p, "color")));
      name->addWidget(cut(str(p, "short")), 1);
      name->addWidget(new QLabel(fmt("pct", num(p, "vote"), 1)));
      col->addLayout(name);
      col->addWidget(heading(fmt("num", num(p, "seats"), 0), 2.0));
      n++;
    }
    tilesArea->setWidget(host);
    tilesArea->setFixedHeight(host->sizeHint().height() + 4);
  }

  /* ── the other screens ── */
  static QByteArray text(JsonNode *n) { return take(json_to_string(n, FALSE)).toUtf8(); }
  static JsonObject *parse(const QByteArray &json, JsonNode **node) {
    *node = json.isEmpty() ? nullptr : json_from_string(json.constData(), nullptr);
    return *node && JSON_NODE_HOLDS_OBJECT(*node) ? json_node_get_object(*node) : nullptr;
  }
  /** a control's action (from its item's JSON), with its value if it has one; takes the value */
  void send(const QByteArray &itemJson, JsonNode *value) {
    JsonNode *node;
    JsonNode *answer = engine_page_act(ea, parse(itemJson, &node), value);
    if (answer && JSON_NODE_HOLDS_OBJECT(answer) && json_object_has_member(json_node_get_object(answer), "open")) openPage(str(json_node_get_object(answer), "open"));
    if (answer) json_node_unref(answer);
    json_node_unref(node);
    changed();
  }
  void sendString(const QByteArray &item, const QString &v) { send(item, json_node_init_string(json_node_alloc(), v.toUtf8().constData())); }

  QWidget *pageWidget(JsonObject *it, const QByteArray &json) {
    const QString kind = str(it, "kind"), name = str(it, "label");
    if (kind == "head") return heading(str(it, "text"));
    if (kind == "note") {
      const bool strong = json_object_has_member(it, "strong") && json_object_get_boolean_member(it, "strong");
      return strong ? heading(str(it, "text")) : label(str(it, "text"), true);
    }
    if (kind == "picture") {
      auto *w = new QWidget;
      auto *line = new QHBoxLayout(w);
      line->setContentsMargins(0, 0, 0, 0);
      if (auto *pic = face(it, "pic", 96)) {
        pic->setAccessibleName(name);
        line->addWidget(pic, 0, Qt::AlignHCenter);
      }
      return w;
    }
    if (kind == "row") {
      QStringList figures;
      JsonArray *values = arr(it, "values");
      for (guint i = 0; i < len(values); i++) figures << QString::fromUtf8(json_array_get_string_element(values, i));
      const QString to = str(it, "open"), colour = str(it, "color");
      auto *line = new QHBoxLayout;
      if (auto *pic = face(it, "pic", 24)) line->addWidget(pic);
      else if (!colour.isEmpty()) line->addWidget(mark(colour));
      line->addWidget(cut(name), 1);
      for (const QString &f : figures) line->addWidget(new QLabel(f));
      if (to.isEmpty()) {
        auto *w = new QWidget;
        line->setContentsMargins(4, 3, 4, 3);
        w->setLayout(line);
        return w;
      }
      line->addWidget(new QLabel("›"));
      line->setContentsMargins(4, 4, 4, 4);
      auto *b = pageLink(QString(), to);
      b->setFlat(true);
      b->setAccessibleName(name);
      b->setLayout(line);
      b->setMinimumHeight(line->sizeHint().height());
      return b;
    }
    if (kind == "button") {
      auto *b = new QPushButton(name);
      b->setEnabled(!(json_object_has_member(it, "disabled") && json_object_get_boolean_member(it, "disabled")));
      if (json_object_has_member(it, "copy")) {
        const QString copy = str(it, "copy");
        connect(b, &QPushButton::clicked, this, [copy] { QGuiApplication::clipboard()->setText(copy); });
      } else if (json_object_has_member(it, "open")) {
        const QString to = str(it, "open");
        connect(b, &QPushButton::clicked, this, [this, to] { openPage(to); });
      } else {
        connect(b, &QPushButton::clicked, this, [this, json] { send(json, nullptr); });
      }
      return b;
    }
    if (kind == "toggle") {
      // a checkbox doesn't wrap its words: a long one gets a label of its own beside it
      const bool long_ = name.size() > 40;
      auto *b = new QCheckBox(long_ ? QString() : name);
      if (!str(it, "color").isEmpty()) b->setIcon(swatch(str(it, "color")));
      b->setAccessibleName(name);
      b->setChecked(json_object_get_boolean_member(it, "value"));
      connect(b, &QCheckBox::toggled, this, [this, json](bool on) { send(json, json_node_init_boolean(json_node_alloc(), on)); });
      if (!long_) return b;
      auto *w = new QWidget;
      auto *line = new QHBoxLayout(w);
      line->setContentsMargins(0, 0, 0, 0);
      line->addWidget(b, 0, Qt::AlignTop);
      line->addWidget(label(name), 1);
      return w;
    }
    auto *box = new QWidget;
    auto *col = bare(box, 2);
    if (!name.isEmpty()) col->addWidget(label(name, true));
    if (kind == "slider") {
      auto *line = new QHBoxLayout;
      line->addWidget(slider(num(it, "min"), num(it, "max"), num(it, "step"), num(it, "value"), name, 200,
                             [this, json](double v) { send(json, json_node_init_double(json_node_alloc(), v)); }), 1);
      auto *shown = new QLabel(str(it, "display"));
      shown->setMinimumWidth(56);
      shown->setAlignment(Qt::AlignRight);
      line->addWidget(shown);
      col->addLayout(line);
      return box;
    }
    if (kind == "image") {
      auto *b = new QPushButton(name);
      connect(b, &QPushButton::clicked, this, [this, json] {
        const QString path = QFileDialog::getOpenFileName(this, QString(), QString(), "(*.png *.jpg *.jpeg *.webp *.bmp *.gif)");
        if (path.isEmpty()) return;
        QImageReader reader(path);
        reader.setAutoTransform(true);
        const QImage whole = reader.read();
        if (whole.isNull()) return;
        const int side = qMin(whole.width(), whole.height());
        QImage square(256, 256, QImage::Format_RGB32);
        square.fill(Qt::white);
        {
          QPainter g(&square);
          g.setRenderHint(QPainter::SmoothPixmapTransform);
          g.drawImage(QRect(0, 0, 256, 256), whole, QRect((whole.width() - side) / 2, (whole.height() - side) / 2, side, side));
        }
        QByteArray bytes;
        QBuffer buffer(&bytes);
        buffer.open(QIODevice::WriteOnly);
        if (square.save(&buffer, "JPG", 85)) sendString(json, QStringLiteral("data:image/jpeg;base64,") + QString::fromLatin1(bytes.toBase64()));
      });
      col->addWidget(b, 0, Qt::AlignLeft);
      return box;
    }
    if (kind == "text") {
      const QString was = str(it, "value");
      auto *e = new QLineEdit(was);
      e->setAccessibleName(name);
      // on Enter, and when left if it was changed
      connect(e, &QLineEdit::editingFinished, this, [this, json, e, was] {
        const QString now = e->text();
        if (now == was) return;
        e->setText(was);
        sendString(json, now);
      });
      col->addWidget(e);
      return box;
    }
    auto *d = combo(arr(it, "options"), str(it, "value"), "value", name);
    connect(d, &QComboBox::activated, this, [this, json, d](int i) { sendString(json, d->itemData(i).toString()); });
    col->addWidget(d);
    return box;
  }
  void dropItem(QWidget *w) {
    items->removeWidget(w);
    drop(w);
  }
  // only what changed is rebuilt, so focus and scrolling stay put
  void syncItems(JsonArray *list_) {
    const int n = int(len(list_));
    for (int i = 0; i < n; i++) {
      const QByteArray json = text(json_array_get_element(list_, guint(i)));
      if (i < slots_.size() && slots_[i].json == json) continue;
      QWidget *w = pageWidget(at(list_, guint(i)), json);
      items->insertWidget(i, w);
      if (i < slots_.size()) {
        dropItem(slots_[i].w);
        slots_[i] = { json, w };
      } else {
        slots_.append({ json, w });
      }
    }
    while (slots_.size() > n) dropItem(slots_.takeLast().w);
  }
  void clearItems() {
    while (!slots_.isEmpty()) dropItem(slots_.takeLast().w);
  }
  // the screens that work on the map stand where the sidebar is; the rest are windows over the page
  static bool beside(const QString &id) { return id == "borders" || id == "night" || id == "simulate"; }
  /** the open page's controls; the engine shows its result (the night's count, Simulate's average) as a side effect */
  void fillPage() {
    view->paint = false;
    int every = 0;
    if (!page.isEmpty() && page != "settings") {
      Json root(ea, "page", page.toUtf8().constData());
      if (JsonObject *o = root.object()) {
        panelTitle->setText(str(o, "title"));
        back = str(o, "back");
        panelBack->setText(tr_(back.isEmpty() ? "ib.close" : "menu.back"));
        panelBack->setVisible(beside(page) || !back.isEmpty());
        if (dialog) dialog->setWindowTitle(str(o, "title"));
        panelTitle->setVisible(beside(page));
        view->paint = json_object_has_member(o, "paint");
        if (json_object_has_member(o, "tick")) every = int(num(o, "tick"));
        syncItems(arr(o, "items"));
      }
    }
    if (!every) tick->stop();
    else if (!tick->isActive() || tick->interval() != every) tick->start(every);
  }
  void openPage(const QString &id) {
    world_tools(world)->selecting = world_tools(world)->adding = FALSE;
    // after the signal that asked has finished with its widget
    QTimer::singleShot(0, this, [this, id] {
      page = id;
      clearItems();
      view->zoom = 1;
      view->pan = {};
      tick->stop();
      if (page == "settings") {
        closeDialog();
        showView("prefs");
      } else {
        // (Weekly Elections opened from its card is a window over the start screen, not over the editor)
        if (!page.isEmpty() && !(page == "weekly" && shown() == "start")) showView("editor");
        arrange();
        refresh();
      }
    });
  }
  void closeDialog() {
    if (!dialog) return;
    panel->setParent(nullptr);
    dialog->disconnect(this);
    dialog->hide();
    dialog->deleteLater();
    dialog = nullptr;
  }
  void showDialog() {
    if (!dialog) {
      dialog = new QDialog(this);
      auto *col = bare(dialog);
      col->setContentsMargins(12, 12, 12, 12);
      col->addWidget(panel);
      panel->show();
      dialog->resize(460, 600);
      connect(dialog, &QDialog::finished, this, [this] { openPage(QString()); });
    }
    dialog->show();
  }
  void fillLog() {
    Json root(ea, "page", "command");
    if (root.object()) log->setText(str(at(arr(root.object(), "items"), 0), "text"));
  }
  // Command: Tab completes, up and down recall
  bool eventFilter(QObject *o, QEvent *e) override {
    if (cardsHost && o == cardsHost && e->type() == QEvent::Resize && qMax(1, cardsHost->width() / 210) != cardColumns)
      QTimer::singleShot(0, this, [this] { fillCards(); });
    if (o != entry || e->type() != QEvent::KeyPress) return QMainWindow::eventFilter(o, e);
    const int key = static_cast<QKeyEvent *>(e)->key();
    if (key != Qt::Key_Tab && key != Qt::Key_Up && key != Qt::Key_Down) return false;
    JsonNode *out = key == Qt::Key_Tab ? engine_page_do(ea, "ui.complete", json_node_init_string(json_node_alloc(), entry->text().toUtf8().constData()))
                                       : engine_page_do(ea, "ui.recall", json_node_init_int(json_node_alloc(), key == Qt::Key_Up ? -1 : 1));
    if (out && JSON_NODE_HOLDS_OBJECT(out)) entry->setText(str(json_node_get_object(out), "text"));
    if (out) json_node_unref(out);
    return true;
  }
  // the map alone, after a stroke of the brush
  void remap() {
    view->set(view->paint ? map_borders(cache) : nullptr);
    if (!view->paint) world_load(world);
    mapcard->setVisible(view->paint ? view->map && view->map->shapes->len : !world_empty(world));
  }
  void point(const char *phase, const Shape *s, QPointF w) {
    const QByteArray json = QString("{\"phase\":\"%1\",\"ci\":%2,\"k\":%3,\"unit\":%4,\"x\":%5,\"y\":%6}")
                                .arg(phase).arg(s ? s->id[0] : -1).arg(s ? s->id[1] : -1).arg(s ? s->id[2] : -1)
                                .arg(w.x(), 0, 'f', 4).arg(w.y(), 0, 'f', 4).toUtf8();
    g_free(engine_call(ea, "pointer", json.constData(), NULL));
    if (!qstrcmp(phase, "down")) remap();
    else if (!qstrcmp(phase, "up")) changed();
    else if (!redraw->isActive()) redraw->start();
  }

  /* ── built once ── */
  void buildPanel() {
    auto *col = bare(panel);
    auto *head = new QHBoxLayout;
    QFont f = panelTitle->font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * 1.2);
    panelTitle->setFont(f);
    panelTitle->setWordWrap(true);
    head->addWidget(panelBack);
    head->addWidget(panelTitle, 1);
    connect(panelBack, &QPushButton::clicked, this, [this] { openPage(back); });
    col->addLayout(head);
    auto *list = scrolled();
    list->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    auto *inside = new QWidget;
    items = new QVBoxLayout(inside);
    items->addStretch(1); // keeps the items at the top (an alignment would clip wrapped text)
    list->setWidget(inside);
    col->addWidget(list, 1);

    auto *p = bare(prompt);
    log->setFont(QFontDatabase::systemFont(QFontDatabase::FixedFont));
    log->setAlignment(Qt::AlignLeft | Qt::AlignBottom);
    log->setWordWrap(true);
    log->setTextInteractionFlags(Qt::TextSelectableByMouse);
    auto *logs = scrolled();
    logs->setWidget(log);
    logs->setFixedHeight(150);
    logs->setFrameShape(QFrame::StyledPanel);
    connect(logs->verticalScrollBar(), &QScrollBar::rangeChanged, logs, [logs](int, int most) { logs->verticalScrollBar()->setValue(most); });
    p->addWidget(logs);
    entry->installEventFilter(this);
    connect(entry, &QLineEdit::returnPressed, this, [this] {
      const QString line = entry->text();
      entry->clear();
      sendString("{\"action\":\"ui.command\"}", line);
    });
    p->addWidget(entry);

    cardTimer->setSingleShot(true);
    connect(cardTimer, &QTimer::timeout, this, [this] { cardAgain(); });
    tick->setParent(this);
    connect(tick, &QTimer::timeout, this, [this] {
      JsonNode *out = engine_page_do(ea, "ui.tick", NULL);
      if (out) json_node_unref(out);
      refresh();
    });
    redraw->setSingleShot(true);
    redraw->setInterval(60);
    connect(redraw, &QTimer::timeout, this, [this] { remap(); });
    view->pointed = [this](const char *phase, const Shape *s, QPointF w) { point(phase, s, w); };
  }
  void buildMain() {
    main_ = scrolled();
    auto *pageWidget_ = new QWidget;
    auto *col = new QVBoxLayout(pageWidget_);
    col->setContentsMargins(20, 14, 20, 20);
    col->setSpacing(14);
    auto *f = bare(finding, 6);
    QFont big = headline->font();
    big.setPointSizeF(big.pointSizeF() * 2.1);
    big.setBold(true);
    headline->setFont(big);
    headline->setWordWrap(true);
    sub->setWordWrap(true);
    sub->setForegroundRole(QPalette::PlaceholderText);
    auto *found = new QHBoxLayout;
    auto *told = new QVBoxLayout;
    found->setSpacing(12);
    told->setSpacing(4);
    winner = new QHBoxLayout;
    told->addWidget(headline);
    told->addWidget(sub);
    found->addLayout(winner);
    found->addLayout(told, 1);
    f->addLayout(found);
    f->addLayout(seatbar);
    f->addLayout(buttons);
    col->addWidget(finding);
    auto *middle = new QHBoxLayout(mapsec);
    middle->setContentsMargins(0, 0, 0, 0);
    middle->setSpacing(16);
    auto *mapcol = new QVBoxLayout;
    mapcard->setObjectName("card");
    if (!web_look) static_cast<QFrame *>(mapcard)->setFrameShape(QFrame::StyledPanel);
    auto *in = bare(mapcard);
    in->setContentsMargins(1, 1, 1, 1);
    in->addWidget(view);
    mapcol->addWidget(mapcard, 1);
    mapcol->addLayout(maptools);
    mapcol->addStretch(0);
    middle->addLayout(mapcol, 1);
    asideBox = bare(aside);
    aside->setFixedWidth(327);
    middle->addWidget(aside, 0, Qt::AlignTop);
    col->addWidget(mapsec);
    lowerBox = bare(lower, 16);
    col->addWidget(lower, 1);
    static_cast<QScrollArea *>(main_)->setWidget(pageWidget_);

    // the zoom buttons sit over the map's corner
    zooms = new QWidget(view);
    auto *z = bare(zooms);
    const struct { const char *sign, *key; double f; } marks[] = { { "+", "bd.zoomIn", 1.6 }, { "−", "bd.zoomOut", 1 / 1.6 }, { "⤢", "bd.fit", 1.0 / 40 } };
    for (const auto &m : marks) {
      const double by = m.f;
      auto *b = button(m.sign, [this, by] { view->zoomBy(by, QPointF(view->width() / 2.0, view->height() / 2.0)); });
      b->setFixedSize(30, 30);
      b->setProperty("key", m.key);
      z->addWidget(b);
    }
    zooms->adjustSize();
    view->corner = zooms;
  }

  /* ── the start screen: maps down the side, the chosen one, then a card a map and a card an election ── */
  QPixmap picture(const QString &of, int w, int h) {
    const QString key = QString("%1:%2x%3").arg(of).arg(w).arg(h);
    if (pictures.contains(key)) return pictures[key];
    const qreal dpr = devicePixelRatioF();
    QPixmap p(QSize(w, h) * dpr);
    p.setDevicePixelRatio(dpr);
    const bool dark = palette().color(QPalette::Window).lightness() < 128;
    p.fill(palette().color(QPalette::AlternateBase));
    const QByteArray ws = QByteArray::number(w), hs = QByteArray::number(h);
    const QJsonObject o = QJsonDocument::fromJson(take(engine_call(ea, "startPicture", of.toUtf8().constData(), ws.constData(), hs.constData(), NULL)).toUtf8()).object();
    QPainter cr(&p);
    cr.setRenderHint(QPainter::Antialiasing);
    const QJsonArray colours = o["colors"].toArray(); // (Weekly Elections': each state its own)
    for (const char *which : { "rest", "places" }) {
      const bool mine = !qstrcmp(which, "places");
      const QColor fill = mine ? palette().color(QPalette::Highlight) : QColor(dark ? "#31363b" : "#e1e5ea");
      QPainterPath path;
      const QJsonArray rings = o[which].toArray();
      for (int i = 0; i < rings.size(); i++) {
        const QJsonArray r = rings[i].toArray();
        path.moveTo(r[0].toDouble(), r[1].toDouble());
        for (int j = 2; j + 1 < r.size(); j += 2) path.lineTo(r[j].toDouble(), r[j + 1].toDouble());
        path.closeSubpath();
        if (mine && i < colours.size()) {
          cr.fillPath(path, colourOf(colours[i].toString()));
          path.clear();
        }
      }
      path.setFillRule(Qt::WindingFill);
      cr.fillPath(path, fill);
    }
    cr.end();
    pictures.insert(key, p);
    return p;
  }
  // Weekly Elections' map, with who is standing along its foot
  QPixmap weeklyPicture(JsonObject *c, int w, int h, int face) {
    QPixmap p = picture("weekly", w, h);
    JsonArray *who = arr(c, "faces");
    const int n = who ? int(len(who)) : 0;
    if (!n) return p;
    const int gap = qMax(2, face / 8);
    face = qMin(face, (w - gap * (n + 1)) / n);
    QPainter over(&p);
    int x = (w - (face + gap) * n + gap) / 2;
    for (int i = 0; i < n; i++, x += face + gap) over.drawPixmap(x, h - face - gap, portrait(at(who, i), face, true));
    return p;
  }
  // the card, without the time to ask again, as text to compare
  static QByteArray cardText(JsonObject *c, int *again) {
    *again = int(num(c, "tick"));
    json_object_remove_member(c, "tick");
    JsonNode *n = json_node_init_object(json_node_alloc(), c);
    const QByteArray out = text(n);
    json_node_unref(n);
    return out;
  }
  // it asks the server while the start screen is up: look again until it has its answer, then now and then
  void cardAgain() {
    Json all(ea, "startChoices");
    if (!all.array() || !len(all.array())) return;
    int again;
    if (cardText(at(all.array(), 0), &again) != card_) {
      const bool had = mapList && mapList->hasFocus();
      fillStart();
      if (had) mapList->setFocus();
    } else if (again) cardTimer->start(again);
  }
  void goMap(const QString &map) {
    if (map == "weekly") {
      openPage(map);
      return;
    }
    engine_act(ea, "map", map.toUtf8().constData());
    open.clear();
    showView("editor");
    changed();
  }
  void goElection(const QString &value) {
    if (!value.startsWith("tpl:")) engine_act(ea, "map", "usa");
    engine_act(ea, "election", value.toUtf8().constData());
    open.clear();
    showView("editor");
    changed();
  }
  void fillHero() {
    clear(heroHost->layout());
    Json all(ea, "startChoices");
    for (guint i = 0; all.array() && i < len(all.array()); i++) {
      JsonObject *c = at(all.array(), i);
      if (str(c, "id") != choice) continue;
      QBoxLayout *col;
      QFrame *f = card(&col);
      heroHost->layout()->addWidget(f);
      auto *line = new QHBoxLayout;
      line->setSpacing(18);
      auto *pic = new QLabel;
      pic->setPixmap(choice == "weekly" ? weeklyPicture(c, 300, 170, 44) : picture(choice, 300, 170));
      if (choice == "weekly") {
        QStringList who;
        for (const QJsonValue &v : QJsonDocument::fromJson(text(json_object_get_member(c, "faces"))).array()) who << v.toObject()["text"].toString();
        pic->setAccessibleName(who.join(", "));
      }
      pic->setFixedSize(300, 170);
      line->addWidget(pic);
      auto *words = new QVBoxLayout;
      words->addStretch(1);
      auto *name = label(str(c, "name"));
      QFont big = name->font();
      big.setPointSizeF(big.pointSizeF() * 1.7);
      name->setFont(big);
      words->addWidget(name);
      words->addWidget(label(str(c, "desc"), true));
      const QString id = choice;
      auto *go = button(tr_("menu.start"), [this, id] { goMap(id); });
      go->setObjectName("suggested");
      go->setDefault(!web_look);
      go->setFixedWidth(120);
      words->addWidget(go, 0, Qt::AlignLeft);
      words->addStretch(1);
      line->addLayout(words, 1);
      col->addLayout(line);
    }
  }
  QToolButton *tile(const QPixmap &picture_, const QString &title, const QString &tip, bool on, const QString &under = QString()) {
    auto *b = new QToolButton;
    b->setObjectName(on ? "tileOn" : "tile");
    if (!web_look) {
      b->setCheckable(on);
      b->setChecked(on);
      QFont bold = b->font();
      bold.setBold(true);
      b->setFont(bold);
    }
    b->setToolButtonStyle(Qt::ToolButtonTextUnderIcon);
    b->setIconSize(QSize(188, 100));
    b->setIcon(QIcon(picture_));
    const QFontMetrics fm(b->font());
    b->setText(fm.elidedText(title, Qt::ElideRight, 184) + (under.isEmpty() ? QString() : "\n" + fm.elidedText(under, Qt::ElideRight, 184)));
    b->setAccessibleName(title);
    b->setToolTip(tip);
    b->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Fixed);
    return b;
  }
  void fillCards() {
    if (!cardsHost) return;
    clear(cardsHost->layout());
    auto *col = static_cast<QVBoxLayout *>(cardsHost->layout());
    cardColumns = qMax(1, cardsHost->width() / 210);
    const QString query = search ? search->text() : QString();
    int found = 0;
    auto section = [&](const QString &title, const char *source, const std::function<QToolButton *(JsonObject *)> &make) {
      Json all(ea, source);
      auto *grid = new QGridLayout;
      grid->setSpacing(8);
      int n = 0;
      bool deep = false; // the first tile has a second line: its row takes one each, to stay level
      for (guint i = 0; all.array() && i < len(all.array()); i++)
        if (QToolButton *b = make(at(all.array(), i))) {
          if (!n) deep = b->text().contains('\n');
          else if (deep && n < cardColumns) b->setText(b->text() + "\n ");
          grid->addWidget(b, n / cardColumns, n % cardColumns);
          n++;
        }
      for (int c = 0; c < cardColumns; c++) grid->setColumnStretch(c, 1);
      if (n) {
        col->addWidget(heading(title, 1.25));
        col->addLayout(grid);
      } else {
        delete grid;
      }
      found += n;
    };
    section(tr_("ms.maps"), "startChoices", [&](JsonObject *c) -> QToolButton * {
      const QString id = str(c, "id"), name = str(c, "name");
      if (id == "custom" || !name.contains(query, Qt::CaseInsensitive)) return nullptr; // (no map maker here yet)
      const bool weekly = id == "weekly";
      auto *b = tile(weekly ? weeklyPicture(c, 188, 100, 30) : picture(id, 188, 100), name, str(c, "desc"), id == choice, weekly ? str(c, "desc") : QString());
      connect(b, &QToolButton::clicked, this, [this, id] { goMap(id); });
      return b;
    });
    section(tr_("eg.button"), "startGallery", [&](JsonObject *e) -> QToolButton * {
      const QString value = str(e, "value"), title = str(e, "title"), sub_ = str(e, "sub");
      if (!(title + " " + sub_).contains(query, Qt::CaseInsensitive)) return nullptr;
      auto *b = tile(picture(str(e, "picture"), 188, 100), title, sub_, false);
      connect(b, &QToolButton::clicked, this, [this, value] { goElection(value); });
      return b;
    });
    if (!found) col->addWidget(label(tr_("ms.noneHint"), true));
    col->addStretch(1);
  }
public:
  void openScenario(const QString &path) {
    const char *why = engine_open_file(ea, QFile::encodeName(path).constData());
    if (why) QMessageBox::warning(this, windowTitle(), tr_(why));
    else showView("editor");
    changed();
  }
private:
  void saveScenario() {
    char *name = engine_file_name();
    const QString path = QFileDialog::getSaveFileName(this, QString(), QString::fromUtf8(name), "elabs (*.elabs)");
    g_free(name);
    if (!path.isEmpty() && !engine_save_file(ea, QFile::encodeName(path).constData())) QMessageBox::warning(this, windowTitle(), tr_("file.saveFail"));
  }
  void importScenario() {
    const QString path = QFileDialog::getOpenFileName(this, QString(), QString(), "elabs (*.elabs);;* (*)");
    if (!path.isEmpty()) openScenario(path);
  }
  void fillStart() {
    if (start->layout()) {
      clear(start->layout());
      delete start->layout();
    }
    auto *all = new QHBoxLayout(start);
    all->setContentsMargins(0, 0, 0, 0);
    all->setSpacing(0);
    auto *nav = new QWidget;
    nav->setObjectName("side");
    nav->setAttribute(Qt::WA_StyledBackground);
    nav->setFixedWidth(230);
    auto *col = new QVBoxLayout(nav);
    col->addWidget(label(tr_("ms.maps"), true));
    mapList = new QListWidget;
    mapList->setIconSize(QSize(32, 22));
    if (web_look) mapList->setFrameShape(QFrame::NoFrame);
    mapList->setWordWrap(true);
    mapList->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    Json choices(ea, "startChoices");
    for (guint i = 0; choices.array() && i < len(choices.array()); i++) {
      JsonObject *c = at(choices.array(), i);
      const QString id = str(c, "id");
      if (id == "custom") continue;
      const QString name = id == "weekly" ? str(c, "name") + "\n" + str(c, "desc") : str(c, "name");
      auto *item = new QListWidgetItem(QIcon(picture(id, 32, 22)), name, mapList);
      item->setData(Qt::UserRole, id);
      if (id == choice) mapList->setCurrentItem(item);
    }
    connect(mapList, &QListWidget::currentItemChanged, this, [this](QListWidgetItem *item) {
      if (!item) return;
      choice = item->data(Qt::UserRole).toString();
      fillHero();
      fillCards();
    });
    connect(mapList, &QListWidget::itemActivated, this, [this](QListWidgetItem *item) { goMap(item->data(Qt::UserRole).toString()); });
    col->addWidget(mapList, 1);
    auto *import = button(tr_("menu.import"), [this] { importScenario(); });
    col->addWidget(import);
    const struct { const char *url, *key; } links[] = { { "https://github.com/buildershedd/electoralabomination/releases", "dl.releases" }, { "https://discord.gg/9rtue9q8xJ", "menu.discord" } };
    for (const auto &l : links) {
      auto *a = new QLabel(QString("<a href=\"%1\">%2</a>").arg(l.url, tr_(l.key).toHtmlEscaped()));
      a->setOpenExternalLinks(true);
      a->setWordWrap(true);
      col->addWidget(a);
    }
    all->addWidget(nav);
    auto *area = scrolled();
    auto *right = new QWidget;
    auto *rc = new QVBoxLayout(right);
    rc->setContentsMargins(18, 14, 18, 18);
    rc->setSpacing(16);
    heroHost = new QWidget;
    bare(heroHost);
    rc->addWidget(heroHost);
    cardsHost = new QWidget;
    bare(cardsHost, 10);
    cardsHost->installEventFilter(this);
    rc->addWidget(cardsHost, 1);
    area->setWidget(right);
    all->addWidget(area, 1);
    fillHero();
    fillCards();
    int again = 0;
    if (choices.array() && len(choices.array())) card_ = cardText(at(choices.array(), 0), &again);
    if (again) cardTimer->start(again);
    else cardTimer->stop();
  }

  /* ── Preferences: a page of its own, from the engine's controls ── */
  void fillPrefs() {
    if (prefsPage->layout()) {
      clear(prefsPage->layout());
      delete prefsPage->layout();
    }
    auto *all = new QVBoxLayout(prefsPage);
    auto *mid = new QHBoxLayout;
    QBoxLayout *col;
    QFrame *f = card(&col);
    f->setFixedWidth(520);
    Json root(ea, "page", "settings");
    JsonArray *list_ = root.object() ? arr(root.object(), "items") : nullptr;
    auto *form = new QFormLayout;
    form->setFieldGrowthPolicy(QFormLayout::AllNonFixedFieldsGrow);
    for (guint i = 0; list_ && i < len(list_); i++) {
      JsonObject *it = at(list_, i);
      if (str(it, "kind") != "menu") continue;
      const QByteArray json = text(json_array_get_element(list_, i));
      auto *d = combo(arr(it, "options"), str(it, "value"), "value", str(it, "label"));
      connect(d, &QComboBox::activated, this, [this, json, d](int n) { sendString(json, d->itemData(n).toString()); });
      form->addRow(str(it, "label"), d);
    }
    Json film(ea, "intro", nullptr);
    if (film.object()) {
      auto *watch = new QPushButton(QIcon::fromTheme("media-playback-start"), str(film.object(), "watch"));
      connect(watch, &QPushButton::clicked, this, [this] { startIntro(1, true); });
      form->addRow(watch);
    }
    col->addLayout(form);
    mid->addStretch(1);
    mid->addWidget(f);
    mid->addStretch(1);
    all->addSpacing(12);
    all->addLayout(mid);
    all->addStretch(1);
  }

  /* ── a newer release ── asked for on a thread a few seconds after start; nothing shows unless there is one */
  void lookForUpdate() {
    if (!update_target()) return;
    QPointer<Window> me(this);
    QThread *t = QThread::create([me] {
      char *json = update_latest();
      const QByteArray got(json ? json : "");
      g_free(json);
      if (!got.isEmpty()) QMetaObject::invokeMethod(qApp, [me, got] { if (me) me->offerUpdate(got); }, Qt::QueuedConnection);
    });
    QObject::connect(t, &QThread::finished, t, &QObject::deleteLater);
    t->start();
  }
  void offerUpdate(const QByteArray &json) {
    if (intro) { // after the film
      QTimer::singleShot(500, this, [this, json] { offerUpdate(json); });
      return;
    }
    char *out = engine_call(ea, "update", json.constData(), "linux-native", NULL);
    const QJsonObject o = QJsonDocument::fromJson(QByteArray(out)).object();
    g_free(out);
    if (o.isEmpty()) return;
    QMessageBox ask(QMessageBox::Information, o["title"].toString(), o["body"].toString(), QMessageBox::NoButton, this);
    QPushButton *go = ask.addButton(o["go"].toString(), QMessageBox::AcceptRole);
    ask.addButton(o["later"].toString(), QMessageBox::RejectRole);
    ask.setDefaultButton(go);
    ask.exec();
    if (ask.clickedButton() != go) return;
    auto *wait = new QProgressDialog(o["downloading"].toString().replace("{pct}", "0%"), QString(), 0, 100, this);
    wait->setWindowTitle(o["title"].toString());
    wait->setWindowModality(Qt::WindowModal);
    wait->setAutoClose(false);
    wait->setAutoReset(false);
    wait->setMinimumDuration(0);
    wait->show();
    auto *tick = new QTimer(wait);
    QObject::connect(tick, &QTimer::timeout, wait, [wait, o] {
      const int pct = update_percent();
      wait->setValue(pct);
      wait->setLabelText(pct >= 100 ? o["installing"].toString() : o["downloading"].toString().replace("{pct}", QString::number(pct) + "%"));
    });
    tick->start(200);
    const QByteArray url = o["url"].toString().toUtf8();
    const gsize size = static_cast<gsize>(o["size"].toDouble());
    QPointer<Window> me(this);
    QThread *t = QThread::create([me, url, size, o, wait] {
      const bool ok = update_install(url.constData(), size);
      QMetaObject::invokeMethod(qApp, [me, ok, o, wait] {
        if (!me) return;
        wait->deleteLater();
        if (ok) { qApp->quit(); return; }
        QMessageBox no(QMessageBox::Warning, o["title"].toString(), o["failed"].toString(), QMessageBox::NoButton, me);
        QPushButton *page = no.addButton(o["open"].toString(), QMessageBox::AcceptRole);
        no.addButton(o["later"].toString(), QMessageBox::RejectRole);
        no.exec();
        if (no.clickedButton() == page) QDesktopServices::openUrl(QUrl(o["page"].toString()));
      }, Qt::QueuedConnection);
    });
    QObject::connect(t, &QThread::finished, t, &QObject::deleteLater);
    t->start();
  }

  /* ── the intro film ── kind: 1 a first start (and Preferences), 2 the first since an update */
  void startIntro(int kind, bool asked) {
    if (intro || !kind) return;
    const bool still = !style()->styleHint(QStyle::SH_Widget_Animation_Duration, nullptr, this);
    char *info = engine_call(ea, "intro", NULL);
    Intro *f = intro_new(data, info, kind == 2, still && !asked);
    g_free(info);
    if (!f) return;
    engine_intro_seen(ea); // shown: quitting halfway must not bring it back
    intro = new IntroView(f, this);
    intro->done = [this] {
      engine_intro_seen(ea);
      intro->hide();
      intro->deleteLater();
      intro = nullptr;
      bar->setEnabled(true);
      stack->setEnabled(true);
    };
    bar->setEnabled(false);
    stack->setEnabled(false);
    intro->setGeometry(rect());
    intro->show();
    intro->raise();
    intro->focusSkip();
  }

  /* ── the toolbar and its menu ── */
  QToolButton *tool(const char *icon, const QString &text, const std::function<void()> &then) {
    auto *b = new QToolButton;
    b->setText(text);
    b->setIcon(QIcon::fromTheme(icon));
    b->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
    b->setAutoRaise(true);
    connect(b, &QToolButton::clicked, this, then);
    bar->addWidget(b);
    return b;
  }
  void space() {
    auto *s = new QWidget;
    s->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Preferred);
    bar->addWidget(s);
  }
  void title(const QString &words) {
    auto *w = new QWidget;
    auto *line = new QHBoxLayout(w);
    line->setContentsMargins(6, 0, 6, 0);
    const QIcon icon = QIcon::fromTheme("electoral-abomination");
    if (!icon.isNull()) {
      auto *l = new QLabel;
      l->setPixmap(icon.pixmap(22, 22));
      line->addWidget(l);
    }
    line->addWidget(heading(words));
    line->itemAt(line->count() - 1)->widget()->setSizePolicy(QSizePolicy::Fixed, QSizePolicy::Preferred);
    static_cast<QLabel *>(line->itemAt(line->count() - 1)->widget())->setWordWrap(false);
    bar->addWidget(w);
  }
  QString shown() const { return stack->currentWidget() == start ? "start" : stack->currentWidget() == prefsPage ? "prefs" : "editor"; }
  void fillHeader() {
    bar->clear();
    search = nullptr;
    const QString now = shown();
    if (now == "start") {
      title("elabs");
      search = new QLineEdit;
      search->setPlaceholderText(tr_("ms.searchShort"));
      search->setAccessibleName(tr_("ms.search"));
      search->setClearButtonEnabled(true);
      search->setFixedWidth(270);
      connect(search, &QLineEdit::textChanged, this, [this] { fillCards(); });
      bar->addWidget(search);
      space();
    } else if (now == "prefs") {
      tool("go-previous", tr_("menu.back"), [this] {
        page.clear();
        showView(from);
        changed();
      });
      space();
      title(tr_("prefs.title"));
      space();
      return;
    } else {
      QToolButton *hide = tool("view-left-close", tr_(hidden_ ? "view.show" : "view.hide"), [] {});
      hide->setCheckable(true);
      hide->setChecked(hidden_);
      connect(hide, &QToolButton::toggled, this, [this, hide](bool on) {
        hidden_ = on;
        hide->setText(tr_(on ? "view.show" : "view.hide"));
        arrange();
      });
      tool("view-refresh", tr_("mac.resimulate"), [this] { act("resimulate"); });
      tool("configure", tr_("wiz.open"), [this] { openPage("setup:0"); });
      tool("preferences-system", tr_("prefs.title"), [this] { openPage("settings"); });
      space();
      title("elabs");
      space();
    }
    auto *menuButton = new QToolButton;
    menuButton->setText("☰");
    menuButton->setAutoRaise(true);
    menuButton->setPopupMode(QToolButton::InstantPopup);
    menuButton->setToolTip(tr_("menu.title"));
    menuButton->setAccessibleName(tr_("menu.title"));
    auto *menu = new QMenu(menuButton);
    // (the list is made as it opens: tickets and the night need the presidency)
    connect(menu, &QMenu::aboutToShow, this, [this, menu] {
      menu->clear();
      if (shown() == "editor") {
        Json entries(ea, "menu");
        for (guint i = 0; entries.array() && i < len(entries.array()); i++) {
          const QString id = str(at(entries.array(), i), "id");
          if (id != "settings") menu->addAction(str(at(entries.array(), i), "label"), this, [this, id] { openPage(id); });
        }
        menu->addSeparator();
        menu->addAction(tr_("menu.choose"), this, [this] {
          openPage(QString());
          showView("start");
        });
        QAction *undo = menu->addAction(tr_("foot.undo"), this, [this] { act("undo"); });
        Json state(ea, "state");
        if (state.object()) undo->setEnabled(json_object_get_boolean_member(state.object(), "canUndo"));
        menu->addAction(tr_("tty.reset"), this, [this] { act("reset"); });
        menu->addAction(tr_("file.save"), this, [this] { saveScenario(); });
        menu->addAction(tr_("mac.copyCode"), this, [this] { QGuiApplication::clipboard()->setText(take(engine_call(ea, "shareCode", NULL))); });
      } else {
        menu->addAction(tr_("prefs.title"), this, [this] { openPage("settings"); });
      }
      menu->addAction(tr_("file.open"), this, [this] { importScenario(); });
      menu->addAction(tr_("mac.pasteCode"), this, [this] { paste(); });
    });
    menuButton->setMenu(menu);
    bar->addWidget(menuButton);
  }
  void paste() {
    const QByteArray code = QGuiApplication::clipboard()->text().toUtf8();
    if (take(engine_call(ea, "loadCode", code.constData(), NULL)) != "true") QMessageBox::warning(this, windowTitle(), tr_("mac.badCode"));
    else showView("editor");
    changed();
  }
  void showView(const QString &name) {
    if (shown() == name) return;
    if (shown() != "prefs") from = shown();
    stack->setCurrentWidget(name == "start" ? start : name == "prefs" ? prefsPage : editor);
    fillHeader();
  }

  // A rebuild replaces the widgets: keep the page where it was, and the keyboard on the same control.
  static QList<QWidget *> stops(QWidget *in) {
    QList<QWidget *> out;
    for (QWidget *w : in->findChildren<QWidget *>())
      if (w->focusPolicy() != Qt::NoFocus && !w->isHidden()) out << w;
    return out;
  }
  void refresh() {
    QWidget *focused = QApplication::focusWidget(), *within = nullptr;
    int stop = -1;
    for (QWidget *in : { settingsHost, partiesHost, finding, mapsec, lower })
      if (focused && in && in->isAncestorOf(focused) && !view->isAncestorOf(focused) && focused != view) {
        within = in;
        stop = stops(in).indexOf(focused);
      }
    if (within) focused->clearFocus(); // (or it hops to a neighbour, and the page scrolls after it)
    QScrollBar *a = side ? side->verticalScrollBar() : nullptr, *b = static_cast<QScrollArea *>(main_)->verticalScrollBar();
    const int ya = a ? a->value() : 0, yb = b->value();
    const QPointer<QScrollBar> pa = a;
    rebuild();
    const QList<QWidget *> now = within ? stops(within) : QList<QWidget *>();
    if (stop >= 0 && stop < now.size()) now[stop]->setFocus(Qt::OtherFocusReason);
    QTimer::singleShot(0, this, [pa, b, ya, yb] { // once the new widgets are laid out
      if (pa) pa->setValue(ya);
      b->setValue(yb);
    });
  }
  void rebuild() {
    if (readPrefs()) {
      fillHeader();
      fillStart();
      fillPrefs();
      for (QPushButton *b : zooms->findChildren<QPushButton *>()) {
        const QByteArray key = b->property("key").toByteArray();
        b->setToolTip(tr_(key.constData()));
        b->setAccessibleName(tr_(key.constData()));
      }
      view->setAccessibleName(tr_("map.region"));
      entry->setPlaceholderText(tr_("cli.prompt"));
      entry->setAccessibleName(tr_("cli.prompt"));
      arrange();
    }
    fillPage(); // first: a page may show a result of its own
    if (layout_ == LAY_COMMAND) fillLog();
    Json res(ea, "results"), screen(ea, "screen");
    remap();
    const bool paint = view->paint;
    finding->setVisible(!paint);
    aside->setVisible(!paint);
    lower->setVisible(!paint);
    view->setMinimumHeight(paint ? qMax(380, main_->height() - 90) : 380);
    if (!res.object() || !screen.object()) return;
    if (tick->isActive()) { // a count or a simulation in motion: only what moves
      fillResults(res.object(), screen.object(), false);
      return;
    }
    fillMapTools();
    if (!beside(page)) {
      if (settingsHost->parent()) fillSettings();
      if (partiesHost->parent()) fillParties(res.object());
      if (top && layout_ != LAY_COMMAND) top->setFixedHeight(qMin(settingsHost->sizeHint().height() + 26, 250));
    }
    if (tilesArea) fillTiles(res.object());
    fillResults(res.object(), screen.object(), true);
  }

  /* where the sidebar, the settings and the prompt go, by layout */
  void arrange() {
    const bool panelled = beside(page);
    const bool across = !panelled && (layout_ == LAY_RIBBON || layout_ == LAY_CLASSIC);
    if (!page.isEmpty() && page != "settings" && !panelled) {
      if (!dialog) panel->setParent(nullptr);
      showDialog();
    } else {
      closeDialog();
    }
    // lift out what outlives the arrangement
    main_->setParent(nullptr);
    prompt->setParent(nullptr);
    if (!dialog) panel->setParent(nullptr);
    if (settingsHost) {
      settingsHost->setParent(nullptr);
      partiesHost->setParent(nullptr);
    } else {
      settingsHost = new QWidget;
      partiesHost = new QWidget;
      bare(settingsHost, 8);
      bare(partiesHost, 8);
    }
    side = top = tilesArea = nullptr;
    if (editor->layout()) {
      clear(editor->layout());
      delete editor->layout();
    }
    auto *all = bare(editor, 0);
    if (layout_ == LAY_NEO && !panelled) {
      tilesArea = scrolled();
      all->addWidget(tilesArea);
    }
    if (across) {
      top = scrolled();
      auto *holder = new QWidget;
      auto *h = new QVBoxLayout(holder);
      h->addWidget(settingsHost);
      settingsHost->show();
      top->setWidget(holder);
      all->addWidget(top);
    }
    auto *both = new QHBoxLayout;
    both->setSpacing(0);
    if (panelled) {
      auto *w = new QWidget;
      w->setObjectName("side");
      w->setAttribute(Qt::WA_StyledBackground);
      w->setFixedWidth(330);
      (new QVBoxLayout(w))->addWidget(panel);
      panel->show();
      both->addWidget(w);
    } else if (!across && layout_ != LAY_COMMAND && !hidden_) {
      side = scrolled();
      side->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
      side->setFixedWidth(330);
      auto *inside = new QWidget;
      inside->setObjectName("side");
      inside->setAttribute(Qt::WA_StyledBackground);
      auto *col = new QVBoxLayout(inside);
      col->setSpacing(14);
      col->addWidget(settingsHost);
      col->addWidget(partiesHost);
      col->addStretch(1);
      settingsHost->show();
      partiesHost->show();
      side->setWidget(inside);
      both->addWidget(side);
    }
    if (side && layout_ == LAY_BALLOT) {
      both->removeWidget(side);
      both->addWidget(main_, 1);
      both->addWidget(side);
    } else {
      both->addWidget(main_, 1);
    }
    main_->show();
    all->addLayout(both, 1);
    if (layout_ == LAY_COMMAND && page.isEmpty()) {
      all->addWidget(prompt);
      prompt->show();
    }
  }

protected:
  void resizeEvent(QResizeEvent *e) override {
    QMainWindow::resizeEvent(e);
    if (intro) intro->setGeometry(rect());
  }

public:
  Window(Engine *e) : ea(e), cache(map_cache_new(e)) {
    world = view->world = world_new(e);
    view->setFocusPolicy(Qt::StrongFocus);
    view->add = [this](const QString &id, bool whole) {
      const QByteArray json = QString("{\"type\":\"addLand\",\"value\":\"%1\",\"whole\":%2}").arg(id, whole ? "true" : "false").toUtf8();
      g_free(engine_call(ea, "act", json.constData(), NULL));
      changed();
    };
    view->stopped = [this] {
      world_tools(world)->selecting = FALSE;
      changed();
    };
    setWindowTitle("elabs");
    resize(1280, 800);
    view->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
    view->setMinimumSize(320, 380);
    view->picked = [this](const QString &place) {
      open = place;
      changed();
    };
    bar = addToolBar("elabs");
    bar->setMovable(false);
    bar->toggleViewAction()->setEnabled(false);
    connect(new QShortcut(QKeySequence("Ctrl+R"), this), &QShortcut::activated, this, [this] { act("resimulate"); });
    connect(new QShortcut(QKeySequence::Undo, this), &QShortcut::activated, this, [this] { act("undo"); });
    buildPanel();
    buildMain();
    stack->addWidget(start);
    stack->addWidget(editor);
    stack->addWidget(prefsPage);
    setCentralWidget(stack);
    // $EA_PAGE: a screen to open at once (parties, simulate, borders…); $EA_VIEW=editor skips the start screen
    const QString wanted = QString::fromUtf8(qgetenv("EA_PAGE")), seen = QString::fromUtf8(qgetenv("EA_VIEW"));
    if (!wanted.isEmpty()) {
      openPage(wanted); // (in its dialog, where it has one)
    } else if (!seen.isEmpty()) {
      stack->setCurrentWidget(seen == "prefs" ? prefsPage : editor);
    }
    refresh(); // fills and arranges: nothing has been read yet
    if (wanted.isEmpty() && seen.isEmpty()) QTimer::singleShot(0, this, [this] { startIntro(engine_intro_due(ea), false); });
    lookForUpdate();
  }
  ~Window() override {
    delete intro; // closed while it played: it will play next time
    g_free(data);
    closeDialog();
    view->set(nullptr);
    map_cache_free(cache);
    view->world = nullptr;
    world_free(world);
  }
};

/* The widgets, colours, font and icons are the user's Qt theme's: Plasma's, or whatever QT_QPA_PLATFORMTHEME,
 * QT_STYLE_OVERRIDE or -style names. The web's Breeze cards, tiles and highlights are drawn only under Breeze,
 * and where nothing themes Qt (then in Fusion with Breeze's colours). */
static void theme(QApplication &app, bool chosen) {
  if (!chosen) {
    app.setStyle("Fusion");
    const bool dark = app.palette().color(QPalette::Window).lightness() < 128; // the desktop theme's
    QPalette p;
    const auto set = [&p](QPalette::ColorRole r, const char *light, const char *night, bool d) { p.setColor(r, QColor(d ? night : light)); };
    set(QPalette::Window, "#eff0f1", "#202326", dark);
    set(QPalette::Base, "#ffffff", "#141618", dark);
    set(QPalette::AlternateBase, "#f7f7f8", "#1b1e21", dark);
    set(QPalette::Button, "#fcfcfc", "#292c30", dark);
    for (QPalette::ColorRole r : { QPalette::WindowText, QPalette::Text, QPalette::ButtonText, QPalette::ToolTipText }) set(r, "#232629", "#fcfcfc", dark);
    set(QPalette::ToolTipBase, "#ffffff", "#31363b", dark);
    set(QPalette::PlaceholderText, "#707d8a", "#a1a9b1", dark);
    set(QPalette::Highlight, "#3daee9", "#3daee9", dark);
    set(QPalette::HighlightedText, "#ffffff", "#ffffff", dark);
    set(QPalette::Link, "#2980b9", "#3daee9", dark);
    app.setPalette(p);
    QFont f = app.font();
    if (QFontDatabase::families().contains("Noto Sans")) f.setFamily("Noto Sans");
    f.setPointSize(10);
    app.setFont(f);
  }
  web_look = !chosen || !app.style()->name().compare("breeze", Qt::CaseInsensitive);
  if (!web_look) return;
  const QColor hi = app.palette().color(QPalette::Highlight);
  const QString tint = QString("rgba(%1,%2,%3,0.2)").arg(hi.red()).arg(hi.green()).arg(hi.blue());
  const QString css =
      "QFrame#card{background:palette(base);border:1px solid rgba(127,127,127,0.32);border-radius:5px;}"
      "QWidget#side{background:palette(base);}"
      "QWidget#side QListWidget{background:palette(base);}"
      "QWidget#side QListWidget::item{padding:3px;border:1px solid transparent;border-radius:5px;color:palette(text);}"
      "QWidget#side QListWidget::item:selected{border:1px solid palette(highlight);background:%1;color:palette(text);}"
      "QToolButton#tile,QToolButton#tileOn{background:palette(base);border:1px solid rgba(127,127,127,0.32);border-radius:5px;padding:4px;font-weight:bold;}"
      "QToolButton#tile:hover,QToolButton#tileOn{border:1px solid palette(highlight);}"
      "QRadioButton{padding:4px 6px;border-radius:5px;}"
      "QRadioButton:checked{background:%1;}"
      "QPushButton#suggested{background:%1;border:1px solid palette(highlight);border-radius:5px;padding:5px 20px;}";
  app.setStyleSheet(css.arg(tint));
}

int main(int argc, char **argv) {
  bool chosen = qEnvironmentVariableIsSet("QT_QPA_PLATFORMTHEME") || qEnvironmentVariableIsSet("QT_STYLE_OVERRIDE") || qgetenv("XDG_CURRENT_DESKTOP").contains("KDE");
  for (int i = 1; i < argc; i++) chosen |= !qstrncmp(argv[i], "-style", 6); // (QApplication takes it away)
  QApplication app(argc, argv);
  app.setApplicationName("elabs");
  app.setDesktopFileName("com.buildershedd.electoralabomination");
  theme(app, chosen);
  char *lang = engine_system_lang(), *data = engine_find_data();
  if (QLocale().textDirection() == Qt::RightToLeft) app.setLayoutDirection(Qt::RightToLeft);
  Engine *ea = engine_new(data, lang);
  g_free(lang);
  g_free(data);
  if (!ea) return 1;
  int status;
  {
    Window w(ea);
    w.show();
    // a file from the file manager or the command line (Qt has taken its own options out by now)
    const QStringList args = app.arguments();
    for (int i = 1; i < args.size(); i++)
      if (args[i].endsWith(".elabs", Qt::CaseInsensitive)) { w.openScenario(args[i]); break; }
    status = app.exec();
  }
  engine_free(ea);
  return status;
}
