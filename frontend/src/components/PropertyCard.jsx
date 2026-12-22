import { MapPin, Maximize, Heart } from "lucide-react";
import { Link } from "react-router-dom";
import { t } from "@lingui/macro";
import { useLingui } from "@lingui/react";
import { useAuth } from "../context/AuthContext";
import axios from "axios";
import { motion } from "framer-motion";

export default function PropertyCard({ property }) {
  useLingui();
  const { user, updateWishlist } = useAuth();

  const isFavorite = user?.user?.favorites?.includes(property._id);

  const toggleFavorite = async (e) => {
    e.preventDefault(); // Stop navigation to details page
    if (!user) return alert(t`Account created! Please login.`);

    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/users/favorites/toggle`,
        {
          userId: user.user.id,
          propertyId: property._id,
        },
      );
      updateWishlist(res.data.favorites);
    } catch (err) {
      console.error(err);
    }
  };

  const image =
    property?.images?.[0] ||
    "https://images.unsplash.com/photo-1560518883-ce09059eeffa?q=80&w=1200";

  return (
    <article className="card-lift group relative overflow-hidden rounded-[1.35rem] border border-line bg-surface shadow-soft">
      {/* Wishlist Heart Button */}
      <motion.button
        whileTap={{ scale: 0.8 }}
        whileHover={{ scale: 1.12 }}
        transition={{ type: "spring", stiffness: 500, damping: 18 }}
        onClick={toggleFavorite}
        aria-label={isFavorite ? t`Remove from saved properties` : t`Save property`}
        className="absolute top-4 right-4 z-10 p-2.5 rounded-full bg-white/90 dark:bg-neutral-800/90 backdrop-blur-md shadow-lg"
      >
        <Heart
          size={20}
          fill={isFavorite ? "#ef4444" : "none"}
          className={
            isFavorite ? "text-red-500" : "text-slate-600 dark:text-slate-300"
          }
        />
      </motion.button>

      <Link to={`/property/${property?._id}`}>
        <div className="relative overflow-hidden">
          <img loading="lazy"
            src={image}
            className="w-full h-64 object-cover transition-transform duration-[900ms] ease-out group-hover:scale-110"
            alt={property?.title || t`Property`}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night/40 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        </div>

        <div className="p-5">
          <p className="editorial-label mb-2 text-accent-700 dark:text-accent-400">
            {property?.propertyType || t`Private collection`}
            {property?.bedrooms ? ` · ${property.bedrooms} BHK` : ""}
          </p>
          <h3 className="display-face text-2xl text-neutral-900 transition-colors group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-300 line-clamp-1">
            {property?.title || t`New Property`}
          </h3>
          <p className="flex items-center text-slate-500 dark:text-slate-400 text-sm mt-1">
            <MapPin size={16} className="mr-1 text-brand-500" />
            {property?.location || t`Location`}
          </p>

          <div className="flex justify-between items-center mt-4">
            <span className="text-sm font-extrabold text-emerald-900 dark:text-emerald-300">{t`Private pricing · Contact us`}</span>
            {property?.size && (
              <span className="flex items-center text-slate-600 dark:text-slate-400 text-sm">
                <Maximize size={16} className="mr-1" /> {property.size}
              </span>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
}
