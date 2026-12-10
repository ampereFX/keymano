import * as React from "react";
import characters from "./characters.json";
import { useEditor } from "@/store/editor";

const STORAGE = "keymano-unicode-favorites";
const entries = characters as [number, string, string][];

export function UnicodeBrowser() {
  const setKeyOutput = useEditor((s) => s.setKeyOutput);
  const [dragging, setDragging] = React.useState<number | null>(null);
  const [query, setQuery] = React.useState("");
  const [favoritesOnly, setFavoritesOnly] = React.useState(false);
  const [favorites, setFavorites] = React.useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE) || "[]"); } catch { return []; }
  });
  const [limit, setLimit] = React.useState(120);
  const toggle = (code: number) => setFavorites((old) => {
    const next = old.includes(code) ? old.filter((n) => n !== code) : [...old, code];
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  const matches = React.useMemo(() => {
    const q = query.trim().toUpperCase();
    const terms = (q === "+" ? "PLUS" : q).split(/\s+/).filter(Boolean);
    return entries.filter(([code, name, category]) => {
      if (favoritesOnly && !favorites.includes(code)) return false;
      if (!terms.length) return true;
      const haystack = `${name} U+${code.toString(16).toUpperCase()} ${String.fromCodePoint(code)} ${category === "Sm" ? "MATH MATHEMATICAL" : ""}`;
      return terms.every((term) => haystack.includes(term));
    });
  }, [query, favorites, favoritesOnly]);
  return <section className="flex min-h-56 flex-1 flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4" aria-label="Unicode browser">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-display font-semibold">Unicode</h3>
      <input className="km-select min-w-48 flex-1 rounded-lg border border-[var(--border)] p-2 text-sm" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(120); }} placeholder="Search names, characters or U+ code" aria-label="Search Unicode" />
      <button className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm" aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(!favoritesOnly); setLimit(120); }}>{favoritesOnly ? "★ Favorites" : "☆ All characters"} ({favorites.length})</button>
    </div>
    <p className="my-2 text-xs text-[var(--text-muted)]">{matches.length} characters · Drag a character onto a key. Star it to save it for later.</p>
    <div className="flex min-h-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto">
      {matches.slice(0, limit).map(([code, name]) => <div key={code} className="relative rounded border border-[var(--border)]" title={`${name} · U+${code.toString(16).toUpperCase()}`}>
        <button onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(code); }} onPointerUp={(e) => { const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-keycode]"); const key = target?.getAttribute("data-keycode"); if (key != null) void setKeyOutput(Number(key), String.fromCodePoint(code)); setDragging(null); }} onPointerCancel={() => setDragging(null)} className={`h-12 w-12 touch-none cursor-grab select-none text-xl ${dragging === code ? "opacity-50" : ""}`} aria-label={`${name}, drag to key`}>{String.fromCodePoint(code)}</button>
        <button className="absolute right-0 top-0 text-xs" aria-label={`${favorites.includes(code) ? "Remove" : "Add"} ${name} ${favorites.includes(code) ? "from" : "to"} favorites`} onClick={() => toggle(code)}>{favorites.includes(code) ? "★" : "☆"}</button>
      </div>)}
      {matches.length > limit && <button className="px-3 text-sm underline" onClick={() => setLimit(limit + 120)}>Show more</button>}
    </div>
  </section>;
}
