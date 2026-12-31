export function cutout(src: string) {
  return new Promise<string>((done) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const w = (c.width = img.width), h = (c.height = img.height);
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h), p = d.data;
      const bg = [p[0], p[1], p[2]];
      const stack: number[] = [];
      for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
      for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
      while (stack.length) {
        const i = stack.pop()!, o = i * 4;
        if (i < 0 || i >= w * h || !p[o + 3] || bg.some((v, k) => Math.abs(p[o + k] - v) > 28)) continue;
        p[o + 3] = 0;
        stack.push(i - w, i + w);
        if (i % w) stack.push(i - 1);
        if (i % w < w - 1) stack.push(i + 1);
      }
      g.putImageData(d, 0, 0);
      let l = w, r = 0, top = h, bot = 0;
      for (let i = 0; i < w * h; i++) if (p[i * 4 + 3]) { l = Math.min(l, i % w); r = Math.max(r, i % w); top = Math.min(top, (i / w) | 0); bot = Math.max(bot, (i / w) | 0); }
      const o = document.createElement("canvas");
      o.width = r - l + 1; o.height = bot - top + 1;
      o.getContext("2d")!.drawImage(c, -l, -top);
      done(o.toDataURL());
    };
    img.onerror = () => done(src);
    img.src = src;
  });
}

