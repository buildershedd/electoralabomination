/** A command's icon, in the themes whose system shows one (public/icons/<theme>.css; `.ic` in
 *  themes-bars.css and themes-aero.css). Everywhere else it takes no room. */
export const Ico = ({ n }: { n: string }) => <i className="ic" data-ico={n} aria-hidden="true" />;
