// Numbers in the Indian system: K = thousand, L = lakh (100,000), Cr = crore (10,000,000).
const LOC = "en-IN";
const trim = (s) => (s.includes(".") ? s.replace(/\.?0+$/, "") : s);
export function sig(n, digits = 3) {
  if (n == null || !Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  const f = (d, u) => {
    const v = a / d, dec = v >= 100 ? 0 : v >= 10 ? Math.max(0, digits - 2) : Math.max(0, digits - 1);
    return `${n < 0 ? "−" : ""}${trim(v.toFixed(dec))}${u}`;
  };
  if (a >= 9.95e6) return f(1e7, " Cr");
  if (a >= 9.95e4) return f(1e5, " L");
  if (a >= 1e3) return f(1e3, "K");
  return String(Math.round(n));
}
export const compact = (n) => sig(n, 3);
export const popShort = (n) => sig(n, 3);
export const int = (n) => (n == null ? "–" : Math.round(n).toLocaleString(LOC));
export const pct = (x, d = 1) => (x == null ? "–" : (x * 100).toFixed(d) + "%");
export const yieldValue = (y, v) => compact(v);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
