import type { UsdRate } from "./usd-rate";

export interface PollerState {
  data: UsdRate | null;
  /** previous different rate, used to show up/down arrows */
  previous: number | null;
  error: string;
  /** time of the last successful poll (ms) */
  updatedAt: number;
}

type Listener = (s: PollerState) => void;

/**
 * Polls /api/admin/usd-rate every 2 seconds.
 * - one request at a time (a slow response never stacks up)
 * - pauses while the browser tab is hidden and refreshes the moment it is visible again
 * - backs off after errors (2 s → 4 s → 8 s … max 30 s) and recovers by itself
 */
export class UsdRatePoller {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ctrl: AbortController | null = null;
  private listeners = new Set<Listener>();
  private failures = 0;
  private running = false;
  state: PollerState = { data: null, previous: null, error: "", updatedAt: 0 };

  constructor(private readonly intervalMs = 2000, private readonly url = "/api/admin/usd-rate") {}

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    document.addEventListener("visibilitychange", this.onVisibility);
    void this.tick();
  }

  stop() {
    this.running = false;
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.ctrl?.abort();
  }

  private onVisibility = () => {
    if (!this.running) return;
    if (document.hidden) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
    } else if (!this.timer) {
      void this.tick();
    }
  };

  private emit(patch: Partial<PollerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  private schedule() {
    if (!this.running || document.hidden) return;
    const wait = Math.min(30000, this.intervalMs * 2 ** Math.min(this.failures, 4));
    this.timer = setTimeout(() => void this.tick(), wait);
  }

  private async tick() {
    this.timer = null;
    this.ctrl = new AbortController();
    try {
      const res = await fetch(this.url, { cache: "no-store", signal: this.ctrl.signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "خطا");
      const data: UsdRate = json.data ?? json;
      const last = this.state.data?.rate ?? null;
      this.failures = 0;
      this.emit({ data, previous: last !== null && last !== data.rate ? last : this.state.previous, error: data.stale ? "نرخ قدیمی است؛ منابع پاسخ نمی‌دهند." : "", updatedAt: Date.now() });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      this.failures++;
      this.emit({ error: (e as Error).message || "خطا در دریافت نرخ" });
    }
    this.schedule();
  }
}
