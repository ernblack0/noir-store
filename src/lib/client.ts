export async function api<T>(
  url: string,
  options?: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown }
): Promise<T> {
  const method = options?.method || "GET";
  const res = await fetch(url, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: options?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || "خطا در ارتباط با سرور");
  return data;
}
