import { useEffect, useRef, useState } from "react";
import { Palette, Check } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { PALETTES, applyPalette, getStoredPalette } from "../lib/theme";

/** Small popover that swaps the whole app palette at runtime (writes <html data-palette>). */
export default function PaletteSwitcher({ inline = false }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(getStoredPalette);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const esc = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const choose = (id) => { setActive(applyPalette(id)); if (!inline) setOpen(false); };

  const list = (
    <ul role="listbox" aria-label="Colour palette" className="space-y-1">
      {PALETTES.map((p) => (
        <li key={p.id}>
          <button
            role="option"
            aria-selected={active === p.id}
            onClick={() => choose(p.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-neutral-100 dark:hover:bg-neutral-800 ${active === p.id ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
          >
            <span className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full ring-1 ring-black/10">
              <span className="absolute inset-0" style={{ background: p.swatch[0] }} />
              <span className="absolute inset-y-0 right-0 w-1/2" style={{ background: p.swatch[1] }} />
            </span>
            <span className="flex-1 text-neutral-800 dark:text-neutral-100">{p.label}</span>
            {active === p.id && <Check size={16} className="text-brand-600 dark:text-brand-300" />}
          </button>
        </li>
      ))}
    </ul>
  );

  if (inline) return <div className="px-1">{list}</div>;

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Change colour palette"
        aria-expanded={open}
        className="rounded-full p-2.5 text-neutral-600 transition hover:bg-neutral-100 hover:text-brand-600 dark:text-neutral-300 dark:hover:bg-neutral-800"
      >
        <Palette size={20} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 top-12 z-[90] w-60 origin-top-right rounded-2xl border border-line bg-surface p-2 shadow-soft"
          >
            {list}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
