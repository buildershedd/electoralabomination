// Typed re-export of the local TopoJSON decoder (feature/mesh), see topojson.js.
// @ts-ignore -- plain JS module
import * as impl from "./topojson.js";
export const feature: (topology: unknown, object: unknown) => unknown = (impl as any).feature;
export const mesh: (topology: unknown, object?: unknown, filter?: (a: any, b: any) => boolean) => unknown = (impl as any).mesh;
