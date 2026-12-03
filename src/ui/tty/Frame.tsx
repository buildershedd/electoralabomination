// A box drawn in plain ASCII, as a terminal would: +-[ title ]-----+ along the top, | down the sides,
// +-----+ along the bottom, stretching to whatever size the box is.
import type { ReactNode } from "react";

const DASH = "-".repeat(600);
const BARS = "|\n".repeat(300);

export default function Frame({ title, children, className = "", label }: { title?: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <section className={`tty-frame ${className}`} aria-label={label}>
      <div className="tty-rule" aria-hidden="true">
        <span>{title ? `+-[ ${title} ]` : "+"}</span>
        <span className="tty-fill">{DASH}</span>
        <span>+</span>
      </div>
      <div className="tty-sides">
        <span className="tty-bar" aria-hidden="true">{BARS}</span>
        <div className="tty-inner">{children}</div>
        <span className="tty-bar" aria-hidden="true">{BARS}</span>
      </div>
      <div className="tty-rule" aria-hidden="true">
        <span>+</span>
        <span className="tty-fill">{DASH}</span>
        <span>+</span>
      </div>
    </section>
  );
}
