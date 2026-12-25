// Every drop-down list opens in the page's own theme instead of the browser's or the phone's
// system list. The <select> stays the real control (its value, its change event, its label and
// its keyboard arrows all keep working); only the open list is drawn here, as a listbox styled by
// the theme's CSS (.ea-listbox).

let installed = false;
let current: { sel: HTMLSelectElement; box: HTMLElement; close: (refocus: boolean) => void } | null = null;

export function installSelectPopup() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  document.addEventListener(
    "mousedown",
    (e) => {
      const sel = (e.target as Element | null)?.closest?.("select") as HTMLSelectElement | null;
      if (!sel || sel.disabled || sel.multiple || sel.size > 1 || e.button !== 0) return;
      e.preventDefault();
      if (current?.sel === sel) {
        current.close(true);
        return;
      }
      sel.focus({ preventScroll: true });
      open(sel);
    },
    true,
  );
  // touch: stop the phone's own picker (it opens on touchend/click in some browsers)
  document.addEventListener(
    "touchend",
    (e) => {
      const sel = (e.target as Element | null)?.closest?.("select") as HTMLSelectElement | null;
      if (!sel || sel.disabled || sel.multiple || sel.size > 1) return;
      e.preventDefault();
      if (current?.sel === sel) return;
      sel.focus({ preventScroll: true });
      open(sel);
    },
    { capture: true, passive: false },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      const sel = e.target as HTMLSelectElement;
      if (!(sel instanceof HTMLSelectElement) || sel.disabled || sel.multiple || current) return;
      if (e.key === "Enter" || e.key === " " || e.key === "F4" || (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp"))) {
        e.preventDefault();
        open(sel);
      }
    },
    true,
  );
}

function setValue(sel: HTMLSelectElement, value: string) {
  if (sel.value === value) return;
  // set it the way the browser would, so React's onChange sees it
  const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  set?.call(sel, value);
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Is this inside the box, or in the open list of one of its drop-downs? The list is drawn at the end of
 *  the page, not in the box, so a menu that closes on a press outside it has to ask here. */
export const within = (box: Element | null, at: EventTarget | null) =>
  !!box && at instanceof Node && (box.contains(at) || (!!current && current.box.contains(at) && box.contains(current.sel)));

let seq = 0;
function open(sel: HTMLSelectElement) {
  current?.close(false);
  const box = document.createElement("div");
  box.className = "ea-listbox";
  box.setAttribute("role", "listbox");
  box.tabIndex = -1;
  const id = `ea-lb-${++seq}`;
  box.id = id;
  const label = sel.getAttribute("aria-label") ?? sel.labels?.[0]?.textContent ?? "";
  if (label) box.setAttribute("aria-label", label.trim());
  box.dir = getComputedStyle(sel).direction;
  const items: HTMLElement[] = [];
  const values: string[] = [];
  const add = (o: HTMLOptionElement, parent: HTMLElement) => {
    const it = document.createElement("div");
    it.className = "ea-option";
    it.setAttribute("role", "option");
    it.id = `${id}-${items.length}`;
    it.textContent = o.textContent;
    if (o.lang) it.lang = o.lang;
    if (o.disabled) it.setAttribute("aria-disabled", "true");
    if (o.selected) it.setAttribute("aria-selected", "true");
    parent.appendChild(it);
    items.push(it);
    values.push(o.value);
  };
  for (const child of Array.from(sel.children)) {
    if (child instanceof HTMLOptGroupElement) {
      const g = document.createElement("div");
      g.className = "ea-optgroup";
      g.setAttribute("role", "group");
      const h = document.createElement("div");
      h.className = "ea-optgroup-label";
      h.textContent = child.label;
      g.setAttribute("aria-label", child.label);
      g.appendChild(h);
      for (const o of Array.from(child.children)) if (o instanceof HTMLOptionElement) add(o, g);
      box.appendChild(g);
    } else if (child instanceof HTMLOptionElement) add(child, box);
  }
  let active = Math.max(0, sel.selectedIndex);
  const usable = (i: number) => i >= 0 && i < items.length && items[i].getAttribute("aria-disabled") !== "true";
  const show = (i: number) => {
    items.forEach((x, k) => x.classList.toggle("active", k === i));
    if (items[i]) {
      box.setAttribute("aria-activedescendant", items[i].id);
      items[i].scrollIntoView({ block: "nearest" });
    }
  };
  const move = (d: number) => {
    let i = active;
    for (let n = 0; n < items.length; n++) {
      i = Math.max(0, Math.min(items.length - 1, i + d));
      if (usable(i)) break;
    }
    if (usable(i)) {
      active = i;
      show(i);
    }
  };
  const pick = (i: number) => {
    if (!usable(i)) return;
    setValue(sel, values[i]);
    close(true);
  };

  // place it under the select (or above, when there's no room), at least as wide
  document.body.appendChild(box);
  sel.setAttribute("aria-expanded", "true");
  sel.classList.add("ea-open");
  const place = () => {
    const r = sel.getBoundingClientRect();
    const vh = window.innerHeight;
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    box.style.minWidth = `${Math.round(r.width)}px`;
    box.style.maxHeight = "";
    const want = Math.min(box.scrollHeight, 340);
    const down = below >= want || below >= above;
    const room = Math.max(120, down ? below : above);
    box.style.maxHeight = `${Math.min(340, room)}px`;
    const h = Math.min(box.scrollHeight, Math.min(340, room));
    const w = box.offsetWidth;
    let left = box.dir === "rtl" ? r.right - w : r.left;
    left = Math.max(6, Math.min(window.innerWidth - w - 6, left));
    box.style.left = `${Math.round(left)}px`;
    box.style.top = `${Math.round(down ? r.bottom + 2 : r.top - h - 2)}px`;
    box.classList.toggle("up", !down);
  };
  place();
  show(active);
  box.focus({ preventScroll: true });

  let typed = "";
  let typedAt = 0;
  const onKey = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        move(1);
        break;
      case "ArrowUp":
        move(-1);
        break;
      case "PageDown":
        move(8);
        break;
      case "PageUp":
        move(-8);
        break;
      case "Home":
        active = -1;
        move(1);
        break;
      case "End":
        active = items.length;
        move(-1);
        break;
      case "Enter":
      case " ":
        pick(active);
        break;
      case "Escape":
        close(true);
        break;
      case "Tab":
        pick(active);
        return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const now = Date.now();
          typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
          typedAt = now;
          const start = typed.length === 1 ? active + 1 : active;
          for (let n = 0; n < items.length; n++) {
            const i = (start + n) % items.length;
            if (usable(i) && (items[i].textContent ?? "").trim().toLowerCase().startsWith(typed)) {
              active = i;
              show(i);
              break;
            }
          }
          break;
        }
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  const onOver = (e: MouseEvent) => {
    const it = (e.target as Element).closest(".ea-option") as HTMLElement | null;
    const i = it ? items.indexOf(it) : -1;
    if (usable(i) && i !== active) {
      active = i;
      items.forEach((x, k) => x.classList.toggle("active", k === i));
    }
  };
  const onClick = (e: MouseEvent) => {
    const it = (e.target as Element).closest(".ea-option") as HTMLElement | null;
    if (it) pick(items.indexOf(it));
  };
  const onDown = (e: Event) => {
    const t = e.target as Node;
    if (box.contains(t) || t === sel) return;
    close(false);
  };
  const onScroll = (e: Event) => {
    if (e.target instanceof Node && box.contains(e.target)) return;
    close(false);
  };
  box.addEventListener("keydown", onKey);
  box.addEventListener("mousemove", onOver);
  box.addEventListener("click", onClick);
  box.addEventListener("focusout", (e) => {
    const to = e.relatedTarget as Node | null;
    if (to && (box.contains(to) || to === sel)) return;
    if (current?.box === box) close(false);
  });
  document.addEventListener("mousedown", onDown, true);
  document.addEventListener("touchstart", onDown, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", onScroll);

  function close(refocus: boolean) {
    if (current?.box !== box) return;
    current = null;
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("touchstart", onDown, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onScroll);
    sel.removeAttribute("aria-expanded");
    sel.classList.remove("ea-open");
    box.remove();
    if (refocus) sel.focus({ preventScroll: true });
  }
  current = { sel, box, close };
}
