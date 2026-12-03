// The Terminal theme's shared state: what the ASCII map is zoomed to, and a way for the map (or a
// function key) to type a command into the command line.
import { useSyncExternalStore } from "react";

let zoom: string | null = null;
const subs = new Set<() => void>();
const runners = new Set<(cmd: string) => void>();
export const getZoom = () => zoom;
export function setZoom(z: string | null) {
  zoom = z;
  subs.forEach((f) => f());
}
export const useZoom = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => zoom, () => zoom);
/** type a command into the command line, as if the person had */
export const ttyRun = (cmd: string) => runners.forEach((f) => f(cmd));
export const onTtyRun = (f: (cmd: string) => void) => {
  runners.add(f);
  return () => {
    runners.delete(f);
  };
};
