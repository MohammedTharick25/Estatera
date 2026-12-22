import { motion, useReducedMotion } from "framer-motion";
import { Building2 } from "lucide-react";
import { t } from "@lingui/macro";
import useLocaleRerender from "../hooks/useLocaleRerender";

export default function LoadingSpinner({
  fullScreen = false,
  message = t`Finding a place you'll love…`,
}) {
  const prefersReducedMotion = useReducedMotion();
  useLocaleRerender();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`relative isolate flex w-full flex-col items-center justify-center overflow-hidden bg-sunken/60 ${
        fullScreen ? "min-h-[70vh]" : "min-h-72 rounded-3xl"
      }`}
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="relative z-10 flex h-40 w-40 items-center justify-center">
        <motion.div
          animate={prefersReducedMotion ? undefined : { rotate: 360 }}
          transition={{ repeat: Infinity, duration: 12, ease: "linear" }}
          className="absolute inset-0 rounded-full border border-accent-500/40"
        >
          <span className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent-500 shadow-[0_0_18px_var(--accent-500)]" />
        </motion.div>
        <motion.div
          animate={prefersReducedMotion ? undefined : { rotate: -360 }}
          transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
          className="absolute inset-3 rounded-full border border-dashed border-brand-600/30 dark:border-brand-200/25"
        >
          <span className="absolute bottom-3 right-0 h-2 w-2 rounded-full bg-brand-600 shadow-[0_0_14px_var(--brand-500)] dark:bg-brand-300" />
        </motion.div>
        <motion.div
          animate={prefersReducedMotion ? undefined : { scale: [1, 1.06, 1] }}
          transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
          className="flex h-24 w-24 items-center justify-center rounded-full border border-line bg-surface/90 text-brand-700 shadow-soft backdrop-blur dark:text-brand-200"
        >
          <Building2 size={36} strokeWidth={1.4} aria-hidden="true" />
        </motion.div>
      </div>

      <p className="editorial-label mt-7 text-accent-700 dark:text-accent-400">Estatera</p>
      <p className="mt-2 px-6 text-center text-sm font-semibold tracking-wide text-neutral-600 dark:text-neutral-300">{message}</p>
      <div className="mt-5 h-1 w-36 overflow-hidden rounded-full bg-neutral-300 dark:bg-neutral-700" aria-hidden="true">
        <motion.div
          animate={prefersReducedMotion ? { scaleX: 0.45 } : { x: ["-100%", "210%"] }}
          transition={{ repeat: prefersReducedMotion ? 0 : Infinity, duration: prefersReducedMotion ? 0 : 1.8, ease: "easeInOut" }}
          className="h-full w-1/2 origin-left rounded-full bg-gradient-to-r from-accent-500 via-accent-300 to-brand-500"
        />
      </div>
    </div>
  );
}
