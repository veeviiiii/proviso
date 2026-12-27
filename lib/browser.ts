/** Browser-side helper: calls our own API and throws the plain-words error it returns. */
export async function send<T>(url: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  } catch {
    throw new Error("Can't reach the app. Please check your connection.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return data as T;
}
