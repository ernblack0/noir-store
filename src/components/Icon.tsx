export const ICON_PATHS: Record<string, string> = {
  headset: "M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1zm16 0h-3v5h2a1 1 0 0 0 1-1zm-2 5c0 2-2 2-5 2",
  spark: "M12 3c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9Z",
  send: "M21 3 3 11l7 3 3 7zM10 14l5-5",
  chat: "M4 5h16v11H10l-5 4v-4H4zM8 10h.01M12 10h.01M16 10h.01",
  bag: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
  heart: "M12 20S4 15 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15 12 20 12 20Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c1-4 4-5 7-5s6 1 7 5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4 4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
  moon: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z",
  close: "M6 6l12 12M18 6 6 18",
  rotate: "M20 11a8 8 0 1 0-2 6m2-12v6h-6",
  full: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  lock: "M6 11h12v9H6zm2 0V8a4 4 0 0 1 8 0v3",
  check: "M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6zm-3 9 2 2 4-4",
  box: "M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4m-8 4v10",
  truck:
    "M3 6h11v10H3zm11 4h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  trash: "M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v6m4-6v6",
  edit: "M4 20h4L19 9l-4-4L4 16v4Zm10-14 4 4",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 5l7 7-7 7",
};

export function Icon({ n, size }: { n: string; size?: number }) {
  const d = ICON_PATHS[n] || ICON_PATHS.spark;
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
      <path d={d} />
    </svg>
  );
}
