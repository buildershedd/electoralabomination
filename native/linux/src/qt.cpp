// The Qt 6 front: the GTK front's twin (settings, map and results in the Mac, Ribbon, Classic or Ballot
// layout), a thin C++ layer over the same C engine host and map.
#include "map.h"
#include <QtWidgets>

static const char *const LAY_ID[] = { "mac", "ribbon", "classic", "ballot" };
enum Layout { LAY_MAC, LAY_RIBBON, LAY_CLASSIC, LAY_BALLOT, LAYS };

static QString str(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : nullptr;
  return n && JSON_NODE_HOLDS_VALUE(n) && json_node_get_value_type(n) == G_TYPE_STRING ? QString::fromUtf8(json_node_get_string(n)) : QString();
}
static double num(JsonObject *o, const char *k) {
  JsonNode *n = o ? json_object_get_member(o, k) : nullptr;
  return n && JSON_NODE_HOLDS_VALUE(n) ? json_node_get_double(n) : 0;
}
static JsonArray *arr(JsonObject *o, const char *k) { return json_object_get_array_member(o, k); }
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
  ~MapView() override { map_free(map); }
  void set(Map *m) {
    map_free(map);
    map = m;
    setVisible(m && m->shapes->len);
    update();
  }

protected:
  QTransform fit() const {
    double k = qMin((width() - 8) / map->width, (height() - 8) / map->height);
    return QTransform(k, 0, 0, k, (width() - map->width * k) / 2 - map->x * k, (height() - map->height * k) / 2 - map->y * k);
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
  }
  void mouseReleaseEvent(QMouseEvent *e) override {
    if (!map || map->width <= 0 || e->button() != Qt::LeftButton) return;
    const QPointF at = fit().inverted().map(e->position());
    const char *place = map_place_at(map, at.x(), at.y());
    if (place && picked) picked(QString::fromUtf8(place));
  }
};

/* ── the window ── */
class Window : public QMainWindow {
  Engine *ea;
  MapCache *cache;
  MapView *view = new MapView;
  QWidget *body = new QWidget;
  QLabel *headline = new QLabel, *sub = new QLabel;
  QAction *undo = nullptr;
  Layout layout_ = LAY_MAC;
  QString open;
  int tab = 0;
  QPointer<QTabWidget> tabs;
  QPointer<QScrollArea> settingsArea, resultsArea;
  bool pending = false;

  QString tr_(const char *key) const { return take(engine_call(ea, "t", key, NULL)); }
  QString fmt(const char *how, double v, int digits) const { return take(engine_format(ea, how, v, digits)); }
  static QString prefsFile() { return QString::fromUtf8(g_get_user_config_dir()) + "/electoral-abomination-native/layout"; }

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
    engine_act(ea, type.constData(), value.isNull() ? nullptr : value.toUtf8().constData());
    changed();
  }

  static QLabel *label(const QString &text, bool quiet = false) {
    auto *l = new QLabel(text);
    l->setWordWrap(true);
    if (quiet) l->setForegroundRole(QPalette::PlaceholderText);
    return l;
  }
  static QLabel *heading(const QString &text) {
    auto *l = label(text);
    QFont f = l->font();
    f.setBold(true);
    l->setFont(f);
    return l;
  }

  /* ── the settings, from EA.ballot() ── */
  QWidget *control(JsonObject *ctl, const QString &caption) {
    const QString kind = str(ctl, "kind"), text = str(ctl, "label");
    const QByteArray action = str(ctl, "action").toUtf8();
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
    auto *col = new QVBoxLayout(box);
    col->setContentsMargins(0, 0, 0, 0);
    col->setSpacing(2);
    if (!text.isEmpty()) col->addWidget(label(text, true));
    const QString name = text.isEmpty() ? caption : text;
    if (kind == "slider") {
      // a slider of whole steps over the control's own range
      const double min = num(ctl, "min"), step = num(ctl, "step");
      auto *row = new QHBoxLayout;
      auto *s = new QSlider(Qt::Horizontal);
      s->setRange(0, qRound((num(ctl, "max") - min) / step));
      s->setValue(qRound((num(ctl, "value") - min) / step));
      s->setMinimumWidth(130);
      s->setAccessibleName(name);
      auto *rest = new QTimer(s); // act once the hand rests
      rest->setSingleShot(true);
      rest->setInterval(250);
      connect(s, &QSlider::valueChanged, rest, qOverload<>(&QTimer::start));
      connect(rest, &QTimer::timeout, this, [this, action, s, min, step] {
        engine_act_number(ea, action.constData(), min + s->value() * step);
        changed();
      });
      row->addWidget(s, 1);
      row->addWidget(new QLabel(str(ctl, "display")));
      col->addLayout(row);
      return box;
    }
    auto *d = new QComboBox;
    d->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    d->setMinimumContentsLength(20);
    d->setAccessibleName(name);
    JsonArray *options = arr(ctl, "options");
    for (guint i = 0; i < len(options); i++) d->addItem(str(at(options, i), "label"), str(at(options, i), "value"));
    d->setCurrentIndex(qMax(0, d->findData(str(ctl, "value"))));
    connect(d, &QComboBox::activated, this, [this, action, d](int i) { act(action, d->itemData(i).toString()); });
    col->addWidget(d);
    return box;
  }

  // the sections: down a column, side by side across the top, or as tabs (the ribbon)
  QWidget *settings() {
    Json ballot(ea, "ballot");
    JsonArray *sections = ballot.array();
    const bool ribbon = layout_ == LAY_RIBBON, across = layout_ == LAY_CLASSIC;
    auto *host = new QWidget;
    QBoxLayout *all = new QBoxLayout(across ? QBoxLayout::LeftToRight : QBoxLayout::TopToBottom, host);
    all->setSpacing(16);
    if (ribbon) {
      tabs = new QTabWidget;
      all->addWidget(tabs);
    }
    for (guint i = 0; sections && i < len(sections); i++) {
      JsonObject *sec = at(sections, i);
      auto *box = new QWidget;
      QBoxLayout *col = new QBoxLayout(ribbon ? QBoxLayout::LeftToRight : QBoxLayout::TopToBottom, box);
      col->setContentsMargins(ribbon ? 8 : 0, ribbon ? 6 : 0, ribbon ? 8 : 0, ribbon ? 6 : 0);
      if (!ribbon) col->addWidget(heading(str(sec, "caption")));
      JsonArray *cs = arr(sec, "controls");
      for (guint c = 0; c < len(cs); c++)
        if (QWidget *w = control(at(cs, c), str(sec, "caption"))) col->addWidget(w, 0, ribbon ? Qt::AlignTop : Qt::Alignment());
      col->addStretch(1);
      if (ribbon) tabs->addTab(box, str(sec, "caption"));
      else all->addWidget(box, 0, across ? Qt::AlignTop : Qt::Alignment());
    }
    if (ribbon) {
      tabs->setCurrentIndex(tab);
      tabs->setMaximumHeight(tabs->sizeHint().height());
    } else {
      all->addStretch(1);
    }
    return host;
  }

  /* ── the results ── */
  static QPixmap swatch(const QString &hex) {
    double r, g, b;
    map_colour(hex.toUtf8().constData(), &r, &g, &b);
    QPixmap p(10, 10);
    p.fill(QColor::fromRgbF(float(r), float(g), float(b)));
    return p;
  }
  // colour, name (cut to fit), figures
  QWidget *row(const QString &colour, const QString &name, const QStringList &figures, const QString &place = QString()) {
    QWidget *w;
    if (place.isEmpty()) {
      w = new QWidget;
    } else {
      auto *b = new QPushButton;
      b->setFlat(true);
      b->setAccessibleName(name + " " + figures.join(" "));
      connect(b, &QPushButton::clicked, this, [this, place] {
        open = place;
        changed();
      });
      w = b;
    }
    auto *line = new QHBoxLayout(w);
    line->setContentsMargins(4, 3, 4, 3);
    auto *mark = new QLabel;
    mark->setPixmap(swatch(colour));
    line->addWidget(mark);
    auto *n = new QLabel(name);
    n->setMinimumWidth(1);
    n->setSizePolicy(QSizePolicy::Ignored, QSizePolicy::Preferred);
    n->setToolTip(name);
    line->addWidget(n, 1);
    for (const QString &f : figures) line->addWidget(new QLabel(f));
    if (!place.isEmpty()) w->setMinimumHeight(line->sizeHint().height());
    return w;
  }

  QWidget *results() {
    Json res(ea, "results");
    JsonObject *r = res.object();
    auto *host = new QWidget;
    auto *col = new QVBoxLayout(host);
    col->setSpacing(2);
    if (!r) return host;
    JsonArray *parties = arr(r, "parties"), *closest = arr(r, "closest");
    headline->setText(str(r, "headline"));
    sub->setText(str(r, "sub"));
    if (!open.isEmpty()) {
      Json one(ea, "place", open.toUtf8().constData());
      if (JsonObject *p = one.object()) {
        auto *head = new QHBoxLayout;
        auto *name = heading(str(p, "name"));
        auto *close = new QPushButton(tr_("mac.close"));
        connect(close, &QPushButton::clicked, this, [this] {
          open.clear();
          changed();
        });
        head->addWidget(name, 1);
        head->addWidget(close);
        col->addLayout(head);
        JsonArray *shares = arr(p, "shares"), *seats = arr(p, "seats"), *ds = arr(p, "districts");
        for (guint j = 0; j < len(parties); j++) {
          if (element(shares, j) <= 0.05) continue;
          QStringList figures{ fmt("pct", element(shares, j), 1) };
          if (element(seats, j) > 0) figures << fmt("num", element(seats, j), 0);
          col->addWidget(row(str(at(parties, j), "color"), str(at(parties, j), "name"), figures));
        }
        for (guint i = 0; len(ds) > 1 && i < len(ds); i++) {
          JsonObject *d = at(ds, i);
          const int w = int(num(d, "winner"));
          if (w < 0) continue;
          QString dn = str(d, "name");
          if (dn.isEmpty()) dn = tr_("sp.district") + " " + QString::number(int(num(d, "n")));
          col->addWidget(row(str(at(parties, w), "color"), dn, { str(at(parties, w), "short") + " +" + fmt("pct", num(d, "margin") * 100, 1) }));
        }
        col->addStretch(1);
        return host;
      }
      open.clear();
    }
    for (guint j = 0; j < len(parties); j++) {
      JsonObject *p = at(parties, j);
      if (!json_object_get_boolean_member(p, "onBallot") || (num(p, "seats") == 0 && num(p, "vote") < 0.5)) continue;
      col->addWidget(row(str(p, "color"), str(p, "name"), { fmt("pct", num(p, "vote"), 1), "<b>" + fmt("num", num(p, "seats"), 0) + "</b>" }));
    }
    col->addWidget(heading(tr_("sp.closest")));
    for (guint i = 0; i < len(closest) && i < 8; i++) {
      JsonObject *c = at(closest, i), *w = at(parties, guint(num(c, "winner")));
      const QString d = str(c, "label");
      col->addWidget(row(str(w, "color"), d.isEmpty() ? str(c, "name") : str(c, "name") + " · " + d,
                         { str(w, "short") + " +" + fmt("pct", num(c, "margin") * 100, 1) }, str(c, "place")));
    }
    col->addStretch(1);
    return host;
  }

  static QScrollArea *scrolled() {
    auto *s = new QScrollArea;
    s->setWidgetResizable(true);
    s->setFrameShape(QFrame::NoFrame);
    return s;
  }
  static void put(QScrollArea *s, QWidget *w) {
    const int x = s->horizontalScrollBar()->value(), y = s->verticalScrollBar()->value();
    s->setWidget(w); // (the old one is deleted)
    w->adjustSize();
    s->horizontalScrollBar()->setValue(x);
    s->verticalScrollBar()->setValue(y);
  }

  void refresh() {
    if (tabs) tab = tabs->currentIndex();
    view->set(map_build(cache));
    put(settingsArea, settings());
    put(resultsArea, results());
    // across the top: as tall as the settings are, up to a point
    if (layout_ == LAY_RIBBON || layout_ == LAY_CLASSIC) {
      settingsArea->setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
      settingsArea->setFixedHeight(settingsArea->widget()->sizeHint().height() + settingsArea->horizontalScrollBar()->sizeHint().height() + 4);
    }
    Json state(ea, "state");
    if (state.object()) undo->setEnabled(json_object_get_boolean_member(state.object(), "canUndo"));
  }

  void arrange() {
    view->setParent(nullptr);
    headline->setParent(nullptr);
    sub->setParent(nullptr);
    body = new QWidget;
    auto *all = new QVBoxLayout(body);
    auto *across = new QHBoxLayout;
    settingsArea = scrolled();
    resultsArea = scrolled();
    auto *middle = new QVBoxLayout;
    middle->addWidget(headline);
    middle->addWidget(sub);
    middle->addWidget(view, 1);
    middle->addStretch(0);
    switch (layout_) {
    case LAY_MAC: // settings, map, results
      settingsArea->setFixedWidth(290);
      resultsArea->setFixedWidth(340);
      across->addWidget(settingsArea);
      across->addLayout(middle, 1);
      across->addWidget(resultsArea);
      break;
    case LAY_BALLOT: { // map with the results under it, the ballot at the right
      auto *left = new QVBoxLayout;
      left->addLayout(middle, 1);
      resultsArea->setFixedHeight(260);
      left->addWidget(resultsArea);
      settingsArea->setFixedWidth(330);
      across->addLayout(left, 1);
      across->addWidget(settingsArea);
      break;
    }
    default: // Ribbon and Classic: the settings across the top
      resultsArea->setFixedWidth(340);
      all->addWidget(settingsArea);
      across->addLayout(middle, 1);
      across->addWidget(resultsArea);
    }
    all->addLayout(across, 1);
    view->setVisible(true);
    setCentralWidget(body); // (the old arrangement is deleted)
  }

public:
  Window(Engine *e) : ea(e), cache(map_cache_new(e)) {
    setWindowTitle("Electoral Abomination");
    resize(1280, 800);
    QFile f(prefsFile());
    if (f.open(QIODevice::ReadOnly)) {
      const QByteArray saved = f.readAll().trimmed();
      for (int i = 0; i < LAYS; i++)
        if (saved == LAY_ID[i]) layout_ = Layout(i);
    }
    QFont big = headline->font();
    big.setPointSizeF(big.pointSizeF() * 1.5);
    big.setBold(true);
    headline->setFont(big);
    headline->setWordWrap(true);
    sub->setWordWrap(true);
    sub->setForegroundRole(QPalette::PlaceholderText);
    view->setMinimumSize(320, 220);
    view->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
    view->setAccessibleName(tr_("map.region"));
    view->picked = [this](const QString &place) {
      open = place;
      changed();
    };

    QToolBar *bar = addToolBar("Electoral Abomination");
    bar->setMovable(false);
    bar->toggleViewAction()->setEnabled(false);
    bar->addAction(tr_("mac.resimulate"), QKeySequence("Ctrl+R"), this, [this] { act("resimulate"); });
    undo = bar->addAction(tr_("foot.undo"), QKeySequence::Undo, this, [this] { act("undo"); });
    bar->addAction(tr_("tty.reset"), this, [this] { act("reset"); });
    auto *space = new QWidget;
    space->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Preferred);
    bar->addWidget(space);
    bar->addAction(tr_("mac.copyCode"), this, [this] { QGuiApplication::clipboard()->setText(take(engine_call(ea, "shareCode", NULL))); });
    bar->addAction(tr_("mac.pasteCode"), this, [this] {
      const QByteArray code = QGuiApplication::clipboard()->text().toUtf8();
      if (take(engine_call(ea, "loadCode", code.constData(), NULL)) != "true") QMessageBox::warning(this, windowTitle(), tr_("mac.badCode"));
      changed();
    });
    auto *lay = new QComboBox;
    for (const char *id : LAY_ID) lay->addItem(tr_((std::string("lay.") + id).c_str()));
    lay->setCurrentIndex(layout_);
    lay->setAccessibleName(tr_("prefs.layout"));
    lay->setToolTip(tr_("prefs.layout"));
    connect(lay, &QComboBox::activated, this, [this](int i) {
      layout_ = Layout(i);
      QSaveFile out(prefsFile());
      if (out.open(QIODevice::WriteOnly)) {
        out.write(LAY_ID[i]);
        out.commit();
      }
      arrange();
      refresh();
    });
    bar->addWidget(lay);
    arrange();
    refresh();
  }
  ~Window() override {
    view->set(nullptr);
    map_cache_free(cache);
  }
};

int main(int argc, char **argv) {
  QApplication app(argc, argv);
  app.setApplicationName("Electoral Abomination");
  app.setDesktopFileName("com.buildershedd.electoralabomination");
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
    status = app.exec();
  }
  engine_free(ea);
  return status;
}
