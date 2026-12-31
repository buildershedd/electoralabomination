// A page laid over the app (the Daily challenge, Weekly Elections) takes the keyboard and the screen
// reader with it: everything beside it is set inert while it is up.
import { useEffect, type RefObject } from "react";

export function useInertBehind(page: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = page.current;
    const others = [...(el?.parentElement?.children ?? [])].filter((x): x is HTMLElement => x !== el && x instanceof HTMLElement && !x.inert);
    others.forEach((x) => (x.inert = true));
    return () => others.forEach((x) => (x.inert = false));
  }, [page]);
}
