import * as React from "react";
import { useTranslation } from "react-i18next";
import characters from "./characters.json";
import { useEditor } from "@/store/editor";
import { CharacterPreview } from "./CharacterPreview";
import { compareCategory, inCategory, matchesQuery, type UnicodeCategory, type UnicodeEntry } from "./search";

const STORAGE = "keymano-unicode-favorites";
const entries = characters as UnicodeEntry[];
const categories: UnicodeCategory[] = ["all", "math", "greek", "superscript", "subscript", "arrows", "currency", "punctuation", "letters", "numbers", "symbols"];

export function UnicodeBrowser() {
  const { t } = useTranslation("editor");
  const [previewCode, setPreviewCode] = React.useState<number | null>(null);
  const [selected, setSelected] = React.useState<number[]>([]);
  const [anchor, setAnchor] = React.useState<number | null>(null);
  const [menu, setMenu] = React.useState<{ x: number; y: number; codes: number[] } | null>(null);
  const setKeyOutput = useEditor((s) => s.setKeyOutput);
  const [dragging, setDragging] = React.useState<number | null>(null);
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<UnicodeCategory>("all");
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
  const setFavoriteGroup = (codes: number[], add: boolean) => setFavorites((old) => {
    const next = add ? [...new Set([...old, ...codes])] : old.filter((n) => !codes.includes(n));
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  React.useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu]);
  const matches = React.useMemo(() => {
    const favoriteSet = new Set(favorites);
    const result = entries.filter((entry) => (!favoritesOnly || favoriteSet.has(entry[0])) && inCategory(entry, category) && matchesQuery(entry, query));
    if (category === "superscript" || category === "subscript") result.sort((a, b) => compareCategory(a, b, category));
    return result;
  }, [query, category, favorites, favoritesOnly]);
  const previewEntry = previewCode == null ? undefined : matches.find(([code]) => code === previewCode);
  return <section className="flex min-h-80 flex-1 flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4" aria-label="Unicode browser">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="font-display font-semibold">Unicode</h3>
      <input className="km-select min-w-48 flex-1 rounded-lg border border-[var(--border)] p-2 text-sm" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(120); setSelected([]); setAnchor(null); setPreviewCode(null); }} placeholder="Search names, characters or U+ code" aria-label="Search Unicode" />
      <button className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm" aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(!favoritesOnly); setLimit(120); setSelected([]); setAnchor(null); setPreviewCode(null); }}>{favoritesOnly ? "★ Favorites" : "☆ All characters"} ({favorites.length})</button>
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={t("unicode.category")}>
      {categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => { setCategory(item); setLimit(120); setSelected([]); setAnchor(null); setPreviewCode(null); }} className={"rounded-full border px-2.5 py-1 text-xs " + (category === item ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--panel)]" : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]")}>{t(`unicode.category.${item}`)}</button>)}
    </div>
    <p className="my-2 text-xs text-[var(--text-muted)]">{matches.length} characters · Drag a character onto a key. Star it to save it for later.</p>
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
    <div className="flex min-h-0 min-w-0 flex-1 flex-wrap content-start gap-1 overflow-y-auto">
      {matches.slice(0, limit).map(([code, name]) => <div key={code} className={`relative rounded border ${selected.includes(code) ? "border-[var(--accent)] bg-[var(--panel-2)] ring-1 ring-[var(--accent)]" : "border-[var(--border)]"}`} onContextMenu={(e) => { e.preventDefault(); setPreviewCode(code); const codes = selected.includes(code) ? selected : [code]; if (!selected.includes(code)) { setSelected(codes); setAnchor(code); } setMenu({x: Math.max(8, Math.min(e.clientX, window.innerWidth - 250)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 100)), codes}); }} title={`${name} · U+${code.toString(16).toUpperCase()}`}>
        <button onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(code); }} onPointerUp={(e) => { const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-keycode]"); const key = target?.getAttribute("data-keycode"); if (key != null) void setKeyOutput(Number(key), String.fromCodePoint(code)); setDragging(null); }} onPointerCancel={() => setDragging(null)} onClick={(e) => { setPreviewCode((e.metaKey || e.ctrlKey) && selected.includes(code) ? (selected.filter((n) => n !== code).slice(-1)[0] ?? null) : code); if (e.shiftKey && anchor != null) { const shown = matches.slice(0, limit).map(([n]) => n); const a = shown.indexOf(anchor), b = shown.indexOf(code); if (a >= 0 && b >= 0) setSelected(shown.slice(Math.min(a, b), Math.max(a, b) + 1)); } else if (e.metaKey || e.ctrlKey) { setSelected((old) => old.includes(code) ? old.filter((n) => n !== code) : [...old, code]); setAnchor(code); } else { setSelected([code]); setAnchor(code); } }} aria-pressed={selected.includes(code)} className={`h-12 w-12 touch-none cursor-grab select-none text-xl ${dragging === code ? "opacity-50" : ""}`} aria-label={`${name}, drag to key`}>{String.fromCodePoint(code)}</button>
        <button className="absolute right-0 top-0 text-xs" aria-label={`${favorites.includes(code) ? "Remove" : "Add"} ${name} ${favorites.includes(code) ? "from" : "to"} favorites`} onClick={() => toggle(code)}>{favorites.includes(code) ? "★" : "☆"}</button>
      </div>)}
      {matches.length > limit && <button className="px-3 text-sm underline" onClick={() => setLimit(limit + 120)}>Show more</button>}
    </div>
    <CharacterPreview entry={previewEntry} />
    </div>
    {menu && <><div className="fixed inset-0 z-[60]" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} /><div role="menu" className="fixed z-[61] rounded-lg border border-[var(--border)] bg-[var(--panel)] py-1 shadow-lg" style={{left: menu.x, top: menu.y}}><button role="menuitem" className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-2)]" onClick={() => { setFavoriteGroup(menu.codes, true); setMenu(null); }}>{t("unicode.addFavorites", { count: menu.codes.length })}</button><button role="menuitem" className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-2)]" onClick={() => { setFavoriteGroup(menu.codes, false); setSelected([]); setAnchor(null); setPreviewCode(null); setMenu(null); }}>{t("unicode.removeFavorites", { count: menu.codes.length })}</button></div></>}
  </section>;
}
