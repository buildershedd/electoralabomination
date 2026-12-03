// Local stand-in for the `topojson-client` npm package (not installable here).
// Implements the two functions the app uses — feature() and mesh() — following
// the TopoJSON spec and the reference topojson-client v3 algorithms.
// Difference from upstream: mesh() returns each border arc as its own line
// instead of stitching touching arcs together; the drawn result is the same.

function identity(x) {
  return x;
}

function transform(t) {
  if (t == null) return identity;
  let x0 = 0;
  let y0 = 0;
  const kx = t.scale[0];
  const ky = t.scale[1];
  const dx = t.translate[0];
  const dy = t.translate[1];
  return function (input, i) {
    if (!i) x0 = y0 = 0;
    const n = input.length;
    const output = new Array(n);
    output[0] = (x0 += input[0]) * kx + dx;
    output[1] = (y0 += input[1]) * ky + dy;
    for (let j = 2; j < n; ++j) output[j] = input[j];
    return output;
  };
}

function reverse(array, n) {
  let t;
  let j = array.length;
  let i = j - n;
  while (i < --j) {
    t = array[i];
    array[i++] = array[j];
    array[j] = t;
  }
}

export function object(topology, o) {
  const transformPoint = transform(topology.transform);
  const arcs = topology.arcs;

  function arc(i, points) {
    if (points.length) points.pop();
    const a = arcs[i < 0 ? ~i : i];
    const n = a.length;
    for (let k = 0; k < n; ++k) points.push(transformPoint(a[k], k));
    if (i < 0) reverse(points, n);
  }
  function point(p) {
    return transformPoint(p);
  }
  function line(lineArcs) {
    const points = [];
    for (let i = 0; i < lineArcs.length; ++i) arc(lineArcs[i], points);
    if (points.length < 2) points.push(points[0]);
    return points;
  }
  function ring(ringArcs) {
    const points = line(ringArcs);
    while (points.length < 4) points.push(points[0]);
    return points;
  }
  function polygon(polyArcs) {
    return polyArcs.map(ring);
  }
  function geometry(g) {
    const type = g.type;
    let coordinates;
    switch (type) {
      case "GeometryCollection":
        return { type, geometries: g.geometries.map(geometry) };
      case "Point":
        coordinates = point(g.coordinates);
        break;
      case "MultiPoint":
        coordinates = g.coordinates.map(point);
        break;
      case "LineString":
        coordinates = line(g.arcs);
        break;
      case "MultiLineString":
        coordinates = g.arcs.map(line);
        break;
      case "Polygon":
        coordinates = polygon(g.arcs);
        break;
      case "MultiPolygon":
        coordinates = g.arcs.map(polygon);
        break;
      default:
        return null;
    }
    return { type, coordinates };
  }
  return geometry(o);
}

function feature1(topology, o) {
  const id = o.id;
  const bbox = o.bbox;
  const properties = o.properties == null ? {} : o.properties;
  const geometry = object(topology, o);
  if (id == null && bbox == null) return { type: "Feature", properties, geometry };
  if (bbox == null) return { type: "Feature", id, properties, geometry };
  return { type: "Feature", id, bbox, properties, geometry };
}

export function feature(topology, o) {
  if (typeof o === "string") o = topology.objects[o];
  return o.type === "GeometryCollection"
    ? { type: "FeatureCollection", features: o.geometries.map((g) => feature1(topology, g)) }
    : feature1(topology, o);
}

function extractArcs(topology, obj, filter) {
  const arcs = [];
  const geomsByArc = [];
  let geom;
  const extract0 = (i) => {
    const j = i < 0 ? ~i : i;
    (geomsByArc[j] || (geomsByArc[j] = [])).push({ i, g: geom });
  };
  const extract1 = (a) => a.forEach(extract0);
  const extract2 = (a) => a.forEach(extract1);
  const extract3 = (a) => a.forEach(extract2);
  function geometry(o) {
    geom = o;
    switch (o.type) {
      case "GeometryCollection":
        o.geometries.forEach(geometry);
        break;
      case "LineString":
        extract1(o.arcs);
        break;
      case "MultiLineString":
      case "Polygon":
        extract2(o.arcs);
        break;
      case "MultiPolygon":
        extract3(o.arcs);
        break;
    }
  }
  geometry(obj);
  geomsByArc.forEach(
    filter == null
      ? (geoms) => arcs.push(geoms[0].i)
      : (geoms) => {
          if (filter(geoms[0].g, geoms[geoms.length - 1].g)) arcs.push(geoms[0].i);
        },
  );
  return arcs;
}

export function meshArcs(topology, obj, filter) {
  let arcs;
  if (obj !== undefined) arcs = extractArcs(topology, obj, filter);
  else arcs = topology.arcs.map((_, i) => i);
  return { type: "MultiLineString", arcs: arcs.map((i) => [i]) };
}

export function mesh(topology, obj, filter) {
  return object(topology, meshArcs(topology, obj, filter));
}
