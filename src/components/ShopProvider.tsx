"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import type {
  CartItem,
  CategoryDTO,
  Lang,
  ProductDTO,
  SessionUser,
  SiteSettings,
} from "@/lib/types";

const LS_CART = "noir-cart";
const LS_FAV = "noir-favorites";
const LS_LANG = "noir-lang";
const LS_THEME = "noir-theme";

function readLS<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface ShopContextValue {
  lang: Lang;
  dir: "rtl" | "ltr";
  t: (fa: string, en: string) => string;
  setLang: (lang: Lang) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  user: SessionUser | null;
  userLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-reads the signed-in user from the server (e.g. after a password reset). */
  refreshUser: () => Promise<void>;
  /** Replaces the user in memory with a fresh copy returned by the server. */
  updateUser: (u: SessionUser) => void;
  products: ProductDTO[];
  categories: CategoryDTO[];
  settings: SiteSettings;
  refreshProducts: () => Promise<void>;
  stockOf: (productId: string, color: string, size: string) => number;
  cart: CartItem[];
  addToCart: (productId: string, color: string, size: string, qty?: number) => boolean;
  updateQty: (index: number, qty: number) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  favorites: string[];
  toggleFavorite: (productId: string) => void;
  toast: (message: string) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

export function useShop(): ShopContextValue {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error("useShop must be used inside ShopProvider");
  return ctx;
}

export function ShopProvider({
  children,
  products: initialProducts,
  categories,
  settings,
}: {
  children: React.ReactNode;
  products: ProductDTO[];
  categories: CategoryDTO[];
  settings: SiteSettings;
}) {
  const [lang, setLangState] = useState<Lang>(0);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [userLoading, setUserLoading] = useState(true);
  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useRef(false);
  const userRef = useRef<SessionUser | null>(null);
  userRef.current = user;

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const t = useCallback((fa: string, en: string) => (lang === 0 ? fa : en), [lang]);
  const dir: "rtl" | "ltr" = lang === 0 ? "rtl" : "ltr";

  const toast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 3200);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LS_LANG, JSON.stringify(next));
    } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(LS_THEME, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Apply language and theme to <html>.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang === 0 ? "fa" : "en";
    root.dir = dir;
  }, [lang, dir]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Hydrate from localStorage and restore session.
  useEffect(() => {
    const savedLang = readLS<number>(LS_LANG, 0);
    const savedTheme = readLS<string>(LS_THEME, "light");
    setLangState(savedLang === 1 ? 1 : 0);
    setTheme(savedTheme === "dark" ? "dark" : "light");
    hydrated.current = true;

    api<{ user: SessionUser | null }>("/api/auth/me")
      .then(async ({ user: me }) => {
        if (!me) {
          setCart(readLS<CartItem[]>(LS_CART, []));
          setFavorites(readLS<string[]>(LS_FAV, []));
          return;
        }
        setUser(me);
        const localCart = readLS<CartItem[]>(LS_CART, []);
        const localFav = readLS<string[]>(LS_FAV, []);
        try {
          const mergedCart = await api<{ items: CartItem[] }>("/api/cart", { method: "POST", body: { items: localCart } });
          setCart(mergedCart.items);
          const mergedFav = await api<{ productIds: string[] }>("/api/favorites", { method: "POST", body: { productIds: localFav } });
          setFavorites(mergedFav.productIds);
        } catch {
          setCart(localCart);
          setFavorites(localFav);
        }
      })
      .catch(() => {
        setCart(readLS<CartItem[]>(LS_CART, []));
        setFavorites(readLS<string[]>(LS_FAV, []));
      })
      .finally(() => setUserLoading(false));
  }, []);

  // Persist guest state to localStorage (logged-in state lives on the server).
  useEffect(() => {
    if (!hydrated.current || user) return;
    try {
      window.localStorage.setItem(LS_CART, JSON.stringify(cart));
    } catch {}
  }, [cart, user]);

  useEffect(() => {
    if (!hydrated.current || user) return;
    try {
      window.localStorage.setItem(LS_FAV, JSON.stringify(favorites));
    } catch {}
  }, [favorites, user]);

  const syncCart = useCallback((next: CartItem[]) => {
    if (userRef.current) {
      api("/api/cart", { method: "PUT", body: { items: next } }).catch(() => {});
    }
  }, []);

  const refreshProducts = useCallback(async () => {
    try {
      const list = await api<ProductDTO[]>("/api/products");
      setProducts(list);
    } catch {}
  }, []);

  const stockOf = useCallback(
    (productId: string, color: string, size: string) => {
      const p = products.find((x) => x.id === productId);
      return p?.stock[color]?.[size] ?? 0;
    },
    [products]
  );

  const addToCart = useCallback(
    (productId: string, color: string, size: string, qty = 1) => {
      const p = products.find((x) => x.id === productId);
      if (!p) return false;
      const available = p.stock[color]?.[size] ?? 0;
      if (available <= 0) {
        toast(lang === 0 ? "این سایز و رنگ ناموجود است." : "This color/size is sold out.");
        return false;
      }
      let okAdd = true;
      setCart((prev) => {
        const index = prev.findIndex((i) => i.id === productId && i.color === color && i.size === size);
        const currentQty = index >= 0 ? prev[index].qty : 0;
        if (currentQty + qty > available) {
          okAdd = false;
          toast(
            lang === 0
              ? `حداکثر ${available} عدد از این محصول موجود است.`
              : `Only ${available} item(s) available.`
          );
          return prev;
        }
        const next =
          index >= 0
            ? prev.map((i, idx) => (idx === index ? { ...i, qty: i.qty + qty } : i))
            : [...prev, { id: productId, color, size, qty }];
        syncCart(next);
        return next;
      });
      return okAdd;
    },
    [products, lang, syncCart, toast]
  );

  const updateQty = useCallback(
    (index: number, qty: number) => {
      setCart((prev) => {
        const item = prev[index];
        if (!item) return prev;
        const available = stockOf(item.id, item.color, item.size);
        const nextQty = Math.max(1, Math.min(qty, available || qty, 20));
        if (nextQty === item.qty) return prev;
        const next = prev.map((i, idx) => (idx === index ? { ...i, qty: nextQty } : i));
        syncCart(next);
        return next;
      });
    },
    [stockOf, syncCart]
  );

  const removeFromCart = useCallback(
    (index: number) => {
      setCart((prev) => {
        const next = prev.filter((_, idx) => idx !== index);
        syncCart(next);
        return next;
      });
    },
    [syncCart]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    syncCart([]);
  }, [syncCart]);

  const toggleFavorite = useCallback(
    (productId: string) => {
      let added = false;
      setFavorites((prev) => {
        added = !prev.includes(productId);
        const next = added ? [...prev, productId] : prev.filter((id) => id !== productId);
        if (userRef.current) {
          api("/api/favorites", { method: "POST", body: { productId } }).catch(() => {});
        }
        return next;
      });
      toast(
        added
          ? lang === 0
            ? "به لیست علاقه‌مندی‌ها اضافه شد"
            : "Added to your wishlist"
          : lang === 0
            ? "از لیست علاقه‌مندی‌ها حذف شد"
            : "Removed from your wishlist"
      );
    },
    [lang, toast]
  );

  const adoptUser = useCallback(async (me: SessionUser) => {
    setUser(me);
    const localCart = readLS<CartItem[]>(LS_CART, []);
    const localFav = readLS<string[]>(LS_FAV, []);
    try {
      const mergedCart = await api<{ items: CartItem[] }>("/api/cart", { method: "POST", body: { items: localCart } });
      setCart(mergedCart.items);
      const mergedFav = await api<{ productIds: string[] }>("/api/favorites", { method: "POST", body: { productIds: localFav } });
      setFavorites(mergedFav.productIds);
    } catch {}
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const me = await api<SessionUser>("/api/auth/login", { method: "POST", body: { email, password } });
      await adoptUser(me);
    },
    [adoptUser]
  );

  const register = useCallback(
    async (email: string, password: string, name?: string) => {
      const me = await api<SessionUser>("/api/auth/register", { method: "POST", body: { email, password, name } });
      await adoptUser(me);
    },
    [adoptUser]
  );

  const logout = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST", body: {} });
    setUser(null);
    setCart(readLS<CartItem[]>(LS_CART, []));
    setFavorites(readLS<string[]>(LS_FAV, []));
  }, []);

  const refreshUser = useCallback(async () => {
    const { user: me } = await api<{ user: SessionUser | null }>("/api/auth/me");
    if (me) await adoptUser(me);
    else setUser(null);
  }, [adoptUser]);

  const updateUser = useCallback((u: SessionUser) => setUser(u), []);

  const value = useMemo<ShopContextValue>(
    () => ({
      lang,
      dir,
      t,
      setLang,
      theme,
      toggleTheme,
      user,
      userLoading,
      login,
      register,
      logout,
      refreshUser,
      updateUser,
      products,
      categories,
      settings,
      refreshProducts,
      stockOf,
      cart,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
      favorites,
      toggleFavorite,
      toast,
    }),
    [
      lang,
      dir,
      t,
      setLang,
      theme,
      toggleTheme,
      user,
      userLoading,
      login,
      register,
      logout,
      refreshUser,
      updateUser,
      products,
      categories,
      settings,
      refreshProducts,
      stockOf,
      cart,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
      favorites,
      toggleFavorite,
      toast,
    ]
  );

  return (
    <ShopContext.Provider value={value}>
      {children}
      <div id="noir-toast" role="status" aria-live="polite" className={toastVisible ? "show" : ""}>
        <span className="noir-toast-icon">✦</span>
        <span>{toastMessage}</span>
      </div>
    </ShopContext.Provider>
  );
}
