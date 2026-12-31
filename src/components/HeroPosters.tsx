"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useShop } from "./ShopProvider";
import { useHeroPosters, type HeroPoster } from "@/lib/hero-posters";

const ADVANCE_MS = 5000;

function PosterMedia({ poster, active, first, playing }: { poster: HeroPoster; active: boolean; first: boolean; playing: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const thumb = poster.posterThumbnail || (poster.mediaType === "image" ? poster.mediaUrl : "");

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (active && playing) v.play().catch(() => {});
    else v.pause();
  }, [active, playing]);

  if (poster.mediaType === "video" && poster.mediaUrl && active) {
    return <video ref={videoRef} className="hp-media" src={poster.mediaUrl} poster={thumb || undefined} muted autoPlay loop playsInline preload="auto" aria-hidden="true" disablePictureInPicture />;
  }
  const src = poster.mediaUrl || thumb;
  if (!src) return <span className="hp-art" aria-hidden="true" />;
  return (
    <img
      className="hp-media"
      src={src}
      srcSet={poster.mediaType === "image" ? poster.srcSet : undefined}
      sizes="(min-width: 1200px) 1200px, 100vw"
      alt=""
      width={1600}
      height={900}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : "low"}
      decoding="async"
      draggable={false}
    />
  );
}

/** Hero campaign stage: up to five active posters auto-advance every few seconds; swipe + keyboard also work. */
export function HeroPosters() {
  const { t, lang, products } = useShop();
  const [all] = useHeroPosters();
  const posters = useMemo(() => all.filter((p) => p.active).slice(0, 5), [all]);
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(true);
  const root = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const n = posters.length;
  const idx = n ? i % n : 0;
  const cur = posters[idx];

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Auto-advance every few seconds while the hero is on screen; always loops through all active posters.
  useEffect(() => {
    if (!visible || n < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), ADVANCE_MS);
    return () => clearInterval(id);
  }, [visible, n]);

  const go = (to: number) => setI(((to % n) + n) % n);
  const rtl = typeof document !== "undefined" ? document.documentElement.dir === "rtl" : lang === 0;

  const onKey = (e: React.KeyboardEvent) => {
    if (n < 2) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const forward = (e.key === "ArrowRight") !== rtl;
      go(idx + (forward ? 1 : -1));
    }
  };

  if (!cur) return null;
  const linked = cur.linkedProductId ? products.find((p) => p.id === cur.linkedProductId) : undefined;
  const textDir = cur.dir === "auto" ? undefined : cur.dir;

  return (
    <section
      ref={root}
      className="hp"
      aria-roledescription="carousel"
      aria-label={t("پوسترهای کمپین NOIR", "NOIR campaign posters")}
      tabIndex={0}
      onKeyDown={onKey}
    >
      <h1 className="sr-only">NOIR</h1>
      <div
        className="hp-stage"
        onPointerDown={(e) => (drag.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || n < 2) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - d.y) * 1.4) go(idx + ((dx < 0) !== rtl ? 1 : -1));
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        {posters.map((p, k) => (
          <div key={p.id} className="hp-slide" data-active={k === idx ? "1" : undefined} aria-hidden={k !== idx} role="group" aria-roledescription="slide" aria-label={`${k + 1} / ${n}`}>
            <PosterMedia poster={p} active={k === idx} first={k === 0} playing={visible} />
          </div>
        ))}
        <span className="hp-shade" aria-hidden="true" />

        {/* fixed-height copy panel: slogan, headline, subcopy and CTA are synced with the active poster */}
        <div className="hp-copy" dir={textDir}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={cur.id}
              initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10, filter: "blur(6px)" }}
              transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}
              className="hp-copy-in"
            >
              {cur.slogan && <p className="hp-slogan">{cur.slogan}</p>}
              {cur.headline && <h2>{cur.headline}</h2>}
              {cur.subcopy && <p className="hp-sub">{cur.subcopy}</p>}
              <div className="hp-cta">
                {cur.ctaHref && cur.ctaLabel && (
                  <a className="buy" href={cur.ctaHref}>
                    {cur.ctaLabel}
                  </a>
                )}
                {linked && (
                  <Link className="ghost" href={`/product/${linked.id}`}>
                    {t("مشاهده محصول", "View product")}
                  </Link>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{`${idx + 1} / ${n}: ${cur.headline || cur.slogan}`}</p>
    </section>
  );
}
