export function PhotoNav({ count, index, onChange }: { count: number; index: number; onChange: (i: number) => void }) {
  if (count < 2) return null;
  const go = (d: number) => onChange((index + d + count) % count);
  return (
    <div className="pnav" dir="ltr" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <button type="button" aria-label="previous photo" onClick={() => go(-1)}>‹</button>
      <span>{index + 1} / {count}</span>
      <button type="button" aria-label="next photo" onClick={() => go(1)}>›</button>
    </div>
  );
}
