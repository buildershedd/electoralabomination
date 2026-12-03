declare module "d3-delaunay" {
  export class Delaunay<P> {
    static from(points: Iterable<P>): Delaunay<P>;
    voronoi(bounds?: [number, number, number, number]): {
      cellPolygon(i: number): [number, number][] | null;
    };
  }
}
