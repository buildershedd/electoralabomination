// The Qt 6 front: the GTK front's twin (settings, map and results in the app's layouts, and the other screens from
// the engine's lists of controls), a thin C++ layer over the same C engine host and map.
#include "map.h"
#include <QtWidgets>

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
  /** the borders editor: "down", "move" (onto another shape), "up" */
  std::function<void(const char *, const Shape *, QPointF)> pointed;
  bool paint = false;
  double zoom = 1;
  QPointF pan;
  ~MapView() override { map_free(map); }
  void zoomBy(double f, QPointF at) {
    const double z = qBound(1.0, zoom * f, 40.0), k = z / zoom;
    const QPointF middle(width() / 2.0, height() / 2.0); // the point under the pointer stays put
    pan = z == 1 ? QPointF() : (at - middle) - (at - middle - pan) * k;
    zoom = z;
    update();
  }
  void set(Map *m) {
    map_free(map);
    map = m;
    setVisible(m && m->shapes->len);
    update();
  }

protected:
  QTransform fit() const {
    const double k = qMin((width() - 8) / map->width, (height() - 8) / map->height) * zoom;
    return QTransform(k, 0, 0, k, (width() - map->width * k) / 2 - map->x * k + pan.x(), (height() - map->height * k) / 2 - map->y * k + pan.y());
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
  void mousePressEvent(QMouseEvent *e) override {
    from = e->position() - pan;
    if (paint && map && map->width > 0 && e->button() == Qt::LeftButton) point("down", e->position());
  }
  void mouseMoveEvent(QMouseEvent *e) override {
    if (!paint || !map || map->width <= 0) return;
    if (e->buttons() & Qt::RightButton) {
      pan = e->position() - from;
      update();
    } else if (e->buttons() & Qt::LeftButton) {
      point("move", e->position());
    }
  }
  void wheelEvent(QWheelEvent *e) override {
    if (paint && map && e->angleDelta().y()) zoomBy(e->angleDelta().y() > 0 ? 1.25 : 0.8, e->position());
    else e->ignore();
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
    if (!map->labels->len) return;
    const QTransform t = fit();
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
    if (!map || map->width <= 0 || e->button() != Qt::LeftButton) return;
    if (paint) {
      if (pointed) pointed("up", nullptr, QPointF());
      return;
    }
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
  QPointer<QScrollArea> settingsArea, resultsArea, tilesArea;
  bool pending = false;

  QString page, back;
  QWidget *panel = new QWidget, *zooms = new QWidget, *prompt = new QWidget;
  QLabel *panelTitle = new QLabel, *log = new QLabel;
  QPushButton *panelBack = new QPushButton;
  QScrollArea *list = nullptr;
  QVBoxLayout *items = nullptr;
  struct Slot { QByteArray json; QWidget *w; };
  QList<Slot> slots_;
  QTimer *tick = new QTimer(this), *redraw = new QTimer(this);
  QLineEdit *entry = new QLineEdit;

  QString tr_(const char *key) const { return take(engine_call(ea, "t", key, NULL)); }
  QString fmt(const char *how, double v, int digits) const { return take(engine_format(ea, how, v, digits)); }
  QByteArray prefs; // EA.prefs() as last read
  std::vector<std::function<void()>> relabel;
  // the language and layout chosen in Preferences; true if anything changed
  bool readPrefs() {
    const QByteArray now = take(engine_call(ea, "prefs", NULL)).toUtf8();
    if (now == prefs) return false;
    prefs = now;
    const QJsonObject p = QJsonDocument::fromJson(now).object();
    layout_ = LAY_MAC; // ("theme", the default, is GTK's; here it's this)
    for (int i = 0; i < LAYS; i++)
      if (p["layout"].toString() == LAY_ID[i]) layout_ = Layout(i);
    QGuiApplication::setLayoutDirection(p["rtl"].toBool() ? Qt::RightToLeft : Qt::LeftToRight);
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
    if (kind == "row") {
      QStringList figures;
      JsonArray *values = arr(it, "values");
      for (guint i = 0; i < len(values); i++) figures << QString::fromUtf8(json_array_get_string_element(values, i));
      const QString to = str(it, "open"), colour = str(it, "color");
      if (to.isEmpty()) return row(colour, name, figures);
      auto *b = new QPushButton(name);
      if (!colour.isEmpty()) b->setIcon(swatch(colour));
      b->setFlat(true);
      b->setStyleSheet("text-align:left;padding:4px;");
      connect(b, &QPushButton::clicked, this, [this, to] { openPage(to); });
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
    auto *col = new QVBoxLayout(box);
    col->setContentsMargins(0, 0, 0, 0);
    col->setSpacing(2);
    if (!name.isEmpty()) col->addWidget(label(name, true));
    if (kind == "slider") {
      const double min = num(it, "min"), step = num(it, "step");
      auto *line = new QHBoxLayout;
      auto *r = new QSlider(Qt::Horizontal);
      r->setRange(0, qRound((num(it, "max") - min) / step));
      r->setValue(qRound((num(it, "value") - min) / step));
      r->setAccessibleName(name);
      auto *shown = new QLabel(str(it, "display"));
      shown->setMinimumWidth(56);
      shown->setAlignment(Qt::AlignRight);
      auto *rest = new QTimer(r);
      rest->setSingleShot(true);
      rest->setInterval(200);
      connect(r, &QSlider::valueChanged, rest, qOverload<>(&QTimer::start));
      connect(rest, &QTimer::timeout, this, [this, json, r, min, step] { send(json, json_node_init_double(json_node_alloc(), min + r->value() * step)); });
      line->addWidget(r, 1);
      line->addWidget(shown);
      col->addLayout(line);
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
    auto *d = new QComboBox;
    d->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    d->setMinimumContentsLength(20);
    d->setAccessibleName(name);
    JsonArray *options = arr(it, "options");
    for (guint i = 0; i < len(options); i++) d->addItem(str(at(options, i), "label"), str(at(options, i), "value"));
    d->setCurrentIndex(d->findData(str(it, "value")));
    connect(d, &QComboBox::activated, this, [this, json, d](int i) { sendString(json, d->itemData(i).toString()); });
    col->addWidget(d);
    return box;
  }
  void drop(QWidget *w) {
    items->removeWidget(w); // now: it would hold its place in the column until deleted
    w->hide();
    w->deleteLater();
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
        drop(slots_[i].w);
        slots_[i] = { json, w };
      } else {
        slots_.append({ json, w });
      }
    }
    while (slots_.size() > n) drop(slots_.takeLast().w);
  }
  void clearItems() {
    while (!slots_.isEmpty()) drop(slots_.takeLast().w);
  }
  /** the open page's controls; the engine shows its result (the night's count, Simulate's average) as a side effect */
  void fillPage() {
    Json root(ea, "page", page.toUtf8().constData());
    JsonObject *o = root.object();
    view->paint = false;
    int every = 0;
    if (!page.isEmpty() && o) {
      panelTitle->setText(str(o, "title"));
      back = str(o, "back");
      panelBack->setText(tr_(back.isEmpty() ? "ib.close" : "menu.back"));
      view->paint = json_object_has_member(o, "paint");
      if (json_object_has_member(o, "tick")) every = int(num(o, "tick"));
      syncItems(arr(o, "items"));
    }
    if (!every) tick->stop();
    else if (!tick->isActive() || tick->interval() != every) tick->start(every);
    zooms->setVisible(view->paint);
  }
  void openPage(const QString &id) {
    // after the signal that asked has finished with its widget
    QTimer::singleShot(0, this, [this, id] {
      page = id;
      clearItems();
      view->zoom = 1;
      view->pan = {};
      tick->stop();
      arrange();
      refresh();
    });
  }
  // Neo: a tile a party across the top
  QWidget *tiles() {
    auto *host = new QWidget;
    auto *line = new QHBoxLayout(host);
    line->setContentsMargins(0, 0, 0, 0);
    Json res(ea, "results");
    JsonArray *parties = res.object() ? arr(res.object(), "parties") : nullptr;
    int n = 0;
    for (guint j = 0; parties && j < len(parties) && n < 8; j++) {
      JsonObject *p = at(parties, j);
      if (!json_object_get_boolean_member(p, "onBallot") || num(p, "seats") == 0) continue;
      auto *tile = new QFrame;
      tile->setFrameShape(QFrame::StyledPanel);
      auto *col = new QVBoxLayout(tile);
      col->addWidget(row(str(p, "color"), str(p, "short"), { fmt("pct", num(p, "vote"), 1) }));
      auto *seats = new QLabel(fmt("num", num(p, "seats"), 0));
      QFont f = seats->font();
      f.setPointSizeF(f.pointSizeF() * 2.2);
      f.setBold(true);
      seats->setFont(f);
      col->addWidget(seats);
      line->addWidget(tile, 1);
      n++;
    }
    return host;
  }
  void fillLog() {
    Json root(ea, "page", "command");
    if (root.object()) log->setText(str(at(arr(root.object(), "items"), 0), "text"));
  }
  // Command: Tab completes, up and down recall
  bool eventFilter(QObject *o, QEvent *e) override {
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
  void remap() { view->set(view->paint ? map_borders(cache) : map_build(cache)); }
  void point(const char *phase, const Shape *s, QPointF w) {
    const QByteArray json = QString("{\"phase\":\"%1\",\"ci\":%2,\"k\":%3,\"unit\":%4,\"x\":%5,\"y\":%6}")
                                .arg(phase).arg(s ? s->id[0] : -1).arg(s ? s->id[1] : -1).arg(s ? s->id[2] : -1)
                                .arg(w.x(), 0, 'f', 4).arg(w.y(), 0, 'f', 4).toUtf8();
    g_free(engine_call(ea, "pointer", json.constData(), NULL));
    if (!qstrcmp(phase, "down")) remap();
    else if (!qstrcmp(phase, "up")) changed();
    else if (!redraw->isActive()) redraw->start();
  }
  void buildPanel() {
    auto *col = new QVBoxLayout(panel);
    col->setContentsMargins(0, 0, 0, 0);
    auto *head = new QHBoxLayout;
    QFont f = panelTitle->font();
    f.setBold(true);
    f.setPointSizeF(f.pointSizeF() * 1.2);
    panelTitle->setFont(f);
    panelTitle->setWordWrap(true);
    head->addWidget(panelTitle, 1);
    head->addWidget(panelBack);
    connect(panelBack, &QPushButton::clicked, this, [this] { openPage(back); });
    col->addLayout(head);
    auto *z = new QHBoxLayout(zooms);
    z->setContentsMargins(0, 0, 0, 0);
    const struct { const char *sign, *key; double f; } marks[] = { { "+", "bd.zoomIn", 1.6 }, { "−", "bd.zoomOut", 1 / 1.6 }, { "⊡", "bd.fit", 1.0 / 40 } };
    for (const auto &m : marks) {
      auto *b = new QPushButton(m.sign);
      relabel.push_back([this, b, key = m.key] { b->setToolTip(tr_(key)); b->setAccessibleName(tr_(key)); });
      b->setFixedWidth(40);
      const double by = m.f;
      connect(b, &QPushButton::clicked, this, [this, by] { view->zoomBy(by, QPointF(view->width() / 2.0, view->height() / 2.0)); });
      z->addWidget(b);
    }
    z->addStretch(1);
    col->addWidget(zooms);
    list = scrolled();
    list->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    auto *inside = new QWidget;
    items = new QVBoxLayout(inside);
    items->addStretch(1); // keeps the items at the top (an alignment would clip wrapped text)
    list->setWidgetResizable(true);
    list->setWidget(inside);
    col->addWidget(list, 1);
    panel->setFixedWidth(390);

    auto *p = new QVBoxLayout(prompt);
    p->setContentsMargins(0, 0, 0, 0);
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
    relabel.push_back([this] { entry->setPlaceholderText(tr_("cli.prompt")); entry->setAccessibleName(tr_("cli.prompt")); });
    entry->installEventFilter(this);
    connect(entry, &QLineEdit::returnPressed, this, [this] {
      const QString line = entry->text();
      entry->clear();
      sendString("{\"action\":\"ui.command\"}", line);
    });
    p->addWidget(entry);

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
    if (readPrefs()) {
      for (auto &name : relabel) name();
      arrange();
    }
    if (tabs) tab = tabs->currentIndex();
    fillPage(); // first: a page may show a result of its own
    if (page.isEmpty() && layout_ == LAY_COMMAND) fillLog();
    remap();
    headline->setVisible(!view->paint);
    sub->setVisible(!view->paint);
    if (page.isEmpty() && settingsArea) put(settingsArea, settings());
    if (page.isEmpty() && resultsArea) put(resultsArea, results());
    else delete results(); // (the headline comes with them)
    if (tilesArea) {
      put(tilesArea, tiles());
      tilesArea->setFixedHeight(tilesArea->widget()->sizeHint().height() + 4);
    }
    // across the top: as tall as the settings are, up to a point
    if (page.isEmpty() && (layout_ == LAY_RIBBON || layout_ == LAY_CLASSIC)) {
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
    panel->setParent(nullptr);
    prompt->setParent(nullptr);
    settingsArea = nullptr;
    resultsArea = nullptr;
    tilesArea = nullptr;
    body = new QWidget;
    auto *all = new QVBoxLayout(body);
    auto *across = new QHBoxLayout;
    auto *middle = new QVBoxLayout;
    middle->addWidget(headline);
    middle->addWidget(sub);
    middle->addWidget(view, 1);
    middle->addStretch(0);
    if (!page.isEmpty()) { // a screen of its own: its controls beside the map
      across->addWidget(panel);
      across->addLayout(middle, 1);
      all->addLayout(across, 1);
      setCentralWidget(body);
      panel->show();
      view->setVisible(true);
      return;
    }
    settingsArea = scrolled();
    resultsArea = scrolled();
    switch (layout_) {
    case LAY_NEO: // the parties across the top, then settings, map and the closest races
      tilesArea = scrolled();
      all->addWidget(tilesArea);
      settingsArea->setFixedWidth(290);
      resultsArea->setFixedWidth(330);
      across->addWidget(settingsArea);
      across->addLayout(middle, 1);
      across->addWidget(resultsArea);
      break;
    case LAY_COMMAND: // map and results over the command line
      resultsArea->setFixedWidth(340);
      across->addLayout(middle, 1);
      across->addWidget(resultsArea);
      delete settingsArea.data(); // the command line is the settings
      break;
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
    if (layout_ == LAY_COMMAND) {
      all->addWidget(prompt);
      prompt->show();
    }
    view->setVisible(true);
    setCentralWidget(body); // (the old arrangement is deleted)
  }

public:
  Window(Engine *e) : ea(e), cache(map_cache_new(e)) {
    setWindowTitle("Electoral Abomination");
    resize(1280, 800);
    QFont big = headline->font();
    big.setPointSizeF(big.pointSizeF() * 1.5);
    big.setBold(true);
    headline->setFont(big);
    headline->setWordWrap(true);
    sub->setWordWrap(true);
    sub->setForegroundRole(QPalette::PlaceholderText);
    view->setMinimumSize(320, 220);
    view->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
    relabel.push_back([this] { view->setAccessibleName(tr_("map.region")); });
    view->picked = [this](const QString &place) {
      open = place;
      changed();
    };

    QToolBar *bar = addToolBar("Electoral Abomination");
    bar->setMovable(false);
    bar->toggleViewAction()->setEnabled(false);
    auto named = [this](QAction *a, const char *key) { relabel.push_back([this, a, key] { a->setText(tr_(key)); }); return a; };
    named(bar->addAction("", QKeySequence("Ctrl+R"), this, [this] { act("resimulate"); }), "mac.resimulate");
    undo = named(bar->addAction("", QKeySequence::Undo, this, [this] { act("undo"); }), "foot.undo");
    named(bar->addAction("", this, [this] { act("reset"); }), "tty.reset");
    // the other screens (tickets and the night need the presidency, so the list is made as it opens)
    auto *screens = new QToolButton;
    screens->setText("☰");
    relabel.push_back([this, screens] { screens->setToolTip(tr_("menu.title")); screens->setAccessibleName(tr_("menu.title")); });
    screens->setPopupMode(QToolButton::InstantPopup);
    auto *menu = new QMenu(screens);
    connect(menu, &QMenu::aboutToShow, this, [this, menu] {
      menu->clear();
      Json entries(ea, "menu");
      for (guint i = 0; entries.array() && i < len(entries.array()); i++) {
        const QString id = str(at(entries.array(), i), "id");
        menu->addAction(str(at(entries.array(), i), "label"), this, [this, id] { openPage(id); });
      }
    });
    screens->setMenu(menu);
    bar->addWidget(screens);
    buildPanel();
    page = QString::fromUtf8(qgetenv("EA_PAGE")); // a screen to open at once
    auto *space = new QWidget;
    space->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Preferred);
    bar->addWidget(space);
    named(bar->addAction("", this, [this] { QGuiApplication::clipboard()->setText(take(engine_call(ea, "shareCode", NULL))); }), "mac.copyCode");
    named(bar->addAction("", this, [this] {
      const QByteArray code = QGuiApplication::clipboard()->text().toUtf8();
      if (take(engine_call(ea, "loadCode", code.constData(), NULL)) != "true") QMessageBox::warning(this, windowTitle(), tr_("mac.badCode"));
      changed();
    }), "mac.pasteCode");
    refresh(); // arranges too: nothing has been read yet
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
