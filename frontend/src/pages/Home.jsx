import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, MapPin, Search, ShieldCheck, Sparkles } from "lucide-react";
import PropertyCard from "../components/PropertyCard";
import PropertyCardSkeleton from "../components/common/PropertyCardSkeleton";
import Testimonials from "../components/Testimonials";
import { Reveal, Stagger, StaggerItem, WordReveal } from "../components/motion/Reveal";
import { getProperties } from "../services/property.service";
import { t } from "@lingui/macro";
import { useLingui } from "@lingui/react";

export default function Home() {
  useLingui();
  const navigate = useNavigate();
  const [properties, setProperties] = useState([]); const [location, setLocation] = useState(""); const [type, setType] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { getProperties().then(({ data }) => setProperties(data.slice(0, 3))).catch(console.error).finally(() => setLoading(false)); }, []);
  const search = () => { const query = new URLSearchParams(); if (location.trim()) query.set("location", location.trim()); if (type) query.set("type", type); navigate(`/listings?${query}`); };
  const trust = [t`INDEPENDENTLY VERIFIED`, t`LOCAL EXPERTISE`, t`PRIVATE VIEWINGS`, t`END-TO-END GUIDANCE`];

  return <div className="overflow-hidden bg-canvas">
    {/* ───── Hero ───── */}
    <section className="relative flex min-h-[calc(100svh-5.5rem)] items-center overflow-hidden bg-night px-5 py-12 text-white md:px-10 md:py-16">
      <img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=2200&q=85" alt={t`Contemporary residence`} className="animate-kenburns absolute inset-0 h-full w-full object-cover opacity-55 will-change-transform" />
      <div className="absolute inset-0 bg-gradient-to-r from-night via-night/70 to-night/10" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night/80 to-transparent" />
      <div className="relative mx-auto grid w-full max-w-[76rem] items-center gap-10 lg:grid-cols-[1.25fr_.75fr] lg:gap-14">
        <div>
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }} className="editorial-label mb-4 flex items-center gap-2 text-accent-300"><span className="live-dot" /><Sparkles size={14}/> {t`Curated residences · Tamil Nadu`}</motion.p>
          <h1 className="display-face text-balance text-[length:clamp(2.4rem,5.2vw,5rem)] leading-[1.02]"><WordReveal text={t`A more considered way to find home.`} delay={.15} /></h1>
          <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8, delay: .75, ease: [.16, 1, .3, 1] }} className="mt-5 max-w-xl text-base leading-7 text-neutral-200 md:text-lg md:leading-8">{t`Explore a private collection of verified land, homes, and apartments selected for their place, potential, and enduring character.`}</motion.p>
        </div>
        <div className="animate-float"><motion.div initial={{ opacity: 0, y: 36, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .9, delay: .45, ease: [.16, 1, .3, 1] }} className="rounded-[1.75rem] border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-xl md:p-6">
          <p className="editorial-label mb-5 text-neutral-200">{t`Begin your search`}</p>
          <div className="space-y-3">
            <label className="flex items-center gap-3 rounded-2xl bg-white px-4 text-neutral-800 transition focus-within:ring-2 focus-within:ring-accent-300"><MapPin size={18} className="text-brand-600"/><input value={location} onChange={(e) => setLocation(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} className="w-full bg-transparent py-4 outline-none placeholder:text-neutral-400" placeholder={t`City, locality, or landmark`}/></label>
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <select value={type} onChange={(e) => setType(e.target.value)} className="min-w-0 rounded-2xl bg-white px-3 py-4 text-sm text-neutral-800 outline-none transition focus:ring-2 focus:ring-accent-300 sm:px-4 sm:text-base"><option value="">{t`All property types`}</option><option value="Land">{t`Land`}</option><option value="House">{t`House`}</option><option value="Apartment">{t`Apartment`}</option></select>
              <button onClick={search} className="luxury-button flex items-center gap-2 rounded-2xl px-5 font-bold sm:px-6"><Search size={18}/><span className="hidden sm:inline">{t`Explore`}</span></button>
            </div>
          </div>
        </motion.div></div>
      </div>
    </section>

    {/* ───── Trust marquee ───── */}
    <section className="overflow-hidden border-b border-line bg-sunken py-5" aria-label={t`INDEPENDENTLY VERIFIED`}>
      <div className="flex w-max animate-marquee gap-14 whitespace-nowrap text-[11px] font-bold tracking-[.14em] text-neutral-600 dark:text-neutral-300 sm:text-xs [&:hover]:[animation-play-state:paused]">
        {[...trust, ...trust, ...trust, ...trust].map((label, i) => <span key={i} className="flex items-center gap-14">{label}<span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent-500" /></span>)}
      </div>
    </section>

    {/* ───── Collection ───── */}
    <section className="mx-auto max-w-[76rem] px-5 py-24 md:px-10">
      <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-5">
        <div><p className="editorial-label mb-3 text-accent-700 dark:text-accent-400">{t`The collection`}</p><h2 className="display-face text-4xl text-neutral-900 dark:text-neutral-100 md:text-5xl">{t`Spaces with a point of view.`}</h2></div>
        <Link to="/listings" className="group flex items-center gap-2 text-sm font-bold text-brand-700 dark:text-brand-200"><span className="link-underline">{t`View every property`}</span> <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1.5"/></Link>
      </Reveal>
      {loading
        ? <div className="grid gap-7 md:grid-cols-3">{[0, 1, 2].map((i) => <PropertyCardSkeleton key={i} />)}</div>
        : properties.length
          ? <Stagger className="grid gap-7 md:grid-cols-3">{properties.map((p) => <StaggerItem key={p._id}><PropertyCard property={p}/></StaggerItem>)}</Stagger>
          : <div className="rounded-3xl border border-dashed border-line p-12 text-center text-neutral-500">{t`Our next collection is being prepared. Please return soon.`}</div>}
    </section>

    {/* ───── Confidence ───── */}
    <section className="mx-auto grid max-w-[76rem] gap-10 px-5 pb-24 md:grid-cols-2 md:px-10">
      <Reveal className="flex flex-col justify-between rounded-[2rem] bg-brand-100 p-9 transition-colors dark:bg-neutral-800">
        <div>
          <ShieldCheck className="mb-10 text-brand-700 dark:text-brand-300" size={30}/>
          <p className="editorial-label text-brand-700 dark:text-brand-300">{t`Confidence, built in`}</p>
          <h2 className="display-face mt-3 text-4xl">{t`Every opportunity begins with clarity.`}</h2>
          <p className="mt-5 max-w-md leading-7 text-neutral-600 dark:text-neutral-300">{t`From first search to final visit, our team makes the details legible and the next step simple.`}</p>
        </div>
        <Link to="/contact" className="group mt-8 inline-flex items-center gap-2 font-bold text-brand-700 dark:text-brand-200"><span className="link-underline">{t`Speak with an advisor`}</span> <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1.5"/></Link>
      </Reveal>
      <Reveal delay={.12} className="group relative min-h-[340px] overflow-hidden rounded-[2rem]">
        <img src="https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=85" alt={t`Modern interior`} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"/>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-8 pt-24 text-white"><p className="editorial-label text-accent-300">{t`A private introduction`}</p><p className="display-face mt-2 text-3xl">{t`The right address changes everything.`}</p></div>
      </Reveal>
    </section>
    <Testimonials/>
  </div>;
}
