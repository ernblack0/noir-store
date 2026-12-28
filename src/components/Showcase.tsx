"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ProductDTO } from "@/lib/types";
import { cutout } from "./cutout";

function Cut({ src, alt }: { src: string; alt: string }) {
  const [out, setOut] = useState("");
  useEffect(() => { cutout(src).then(setOut); }, [src]);
  return out ? <img src={out} alt={alt} draggable={false} className="reveal" /> : <i className="smoke smoke-cut" aria-hidden="true" />;
}

export function Showcase({ items, onIndex, onOpen, word, tint, children }: { items: ProductDTO[]; onIndex: (i: number) => void; onOpen: (p: ProductDTO) => void; word: string; tint: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const n = items.length;
  useEffect(() => {
    const update = () => {
      const r = ref.current!.getBoundingClientRect();
      const v = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height - innerHeight))) * (n - 1);
      setP(v);
      onIndex(Math.round(v));
    };
    update();
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    return () => { removeEventListener("scroll", update); removeEventListener("resize", update); };
  }, [n, onIndex]);
  const go = (i: number) => {
    const el = ref.current!;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY + ((el.offsetHeight - innerHeight) * i) / Math.max(1, n - 1), behavior: "smooth" });
  };
  return (
    <div ref={ref} className="show" style={{ height: `${100 + (n - 1) * 70}svh` }}>
      <div className="show-pin">
        <div className="show-stage" style={{ "--tint": tint, "--p": p } as React.CSSProperties}>
          <b className="word-back" aria-hidden="true">{word}</b>
          <b className="word-front" aria-hidden="true">{word}</b>
          {items.map((x, i) => {
            const d = i - p, a = Math.abs(d);
            if (a > 2.2) return null;
            return (
              <button type="button" key={x.id} onClick={() => (a < 0.5 ? onOpen(x) : go(i))}
                style={{ transform: `translateX(calc(-50% + ${d * 75}%)) translateZ(${-a * 280}px) rotateY(${-d * 32}deg)`, opacity: Math.max(0, 1 - a * 0.42), zIndex: 10 - Math.round(a * 3) }}>
                {x.image && <Cut src={x.image} alt={x.name.fa} />}
              </button>
            );
          })}
        </div>
        <nav>{items.map((x, i) => <button type="button" key={x.id} aria-label={x.name.fa} aria-current={i === Math.round(p)} onClick={() => go(i)} />)}</nav>
        {children}
      </div>
    </div>
  );
}
