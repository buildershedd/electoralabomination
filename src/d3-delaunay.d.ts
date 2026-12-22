declare module "d3-delaunay" {
  export class Delaunay<P> {
    static from(points: Iterable<P>): Delaunay<P>;
    neighbors(i: number): Iterable<number>;
    find(x: number, y: number, i?: number): number;
    voronoi(bounds?: [number, number, number, number]): {
      cellPolygon(i: number): [number, number][] | null;
    };
  }
}
