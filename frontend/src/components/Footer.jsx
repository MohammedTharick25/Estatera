import { Link } from "react-router-dom";
import { Home, List, Phone, User } from "lucide-react";
import { t } from "@lingui/macro";
import useLocaleRerender from "../hooks/useLocaleRerender";

export default function Footer() {
  useLocaleRerender();

  return (
    <footer className="relative overflow-hidden bg-night py-16 text-neutral-300">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="relative mx-auto grid max-w-304 grid-cols-1 gap-12 px-5 md:grid-cols-3">
        {/* Brand */}
        <div>
          <p className="editorial-label mb-4 text-accent-300">Estatera</p>
          <h3 className="display-face mb-4 text-4xl font-bold text-white">
            {t`Places made meaningful.`}
          </h3>
          <p className="text-sm leading-relaxed">
            {t`Discover verified premium lands and architecturally stunning homes designed for your future.`}
          </p>
        </div>

        {/* Quick Links */}
        <div>
          <h4 className="text-white font-bold mb-4">{t`Browse Properties`}</h4>

          <ul className="space-y-3 text-sm">
            <li>
              <Link
                to="/"
                className="group flex items-center gap-2 transition hover:translate-x-1 hover:text-white"
              >
                <Home size={16} /> {t`Home`}
              </Link>
            </li>
            <li>
              <Link
                to="/listings"
                className="group flex items-center gap-2 transition hover:translate-x-1 hover:text-white"
              >
                <List size={16} /> {t`Available Listings`}
              </Link>
            </li>
            <li>
              <Link
                to="/contact"
                className="group flex items-center gap-2 transition hover:translate-x-1 hover:text-white"
              >
                <Phone size={16} /> {t`Call Us`}
              </Link>
            </li>
            <li>
              <Link
                to="/profile"
                className="group flex items-center gap-2 transition hover:translate-x-1 hover:text-white"
              >
                <User size={16} /> {t`Profile`}
              </Link>
            </li>
          </ul>
        </div>

        {/* Contact */}
        <div>
          <h4 className="text-white font-bold mb-4">{t`Contact Our Experts`}</h4>

          <div className="space-y-2 text-sm">
            <p>{t`Office Address`}: Pudupattinam, Kalpakkam</p>
            <p>{t`Email Us`}: estatera.team@gmail.com</p>
            <p>{t`Call Us`}: +91 97916 74849</p>
          </div>
        </div>
      </div>

      {/* Bottom */}
      <div className="mx-auto mt-12 max-w-304 border-t border-white/15 px-5 pt-6 text-center text-xs text-neutral-400">
        © {new Date().getFullYear()} Estatera. {t`Luxury Living`} {t`Redefined`}
      </div>
    </footer>
  );
}
