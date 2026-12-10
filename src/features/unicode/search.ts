import mathRanges from "./math-ranges.json";
import greekRanges from "./greek-ranges.json";
import variants from "./script-variants.json";

const superscript = new Map<number, number | null>(variants.superscript as [number, number | null][]);
const subscript = new Map<number, number | null>(variants.subscript as [number, number | null][]);

export type UnicodeEntry = [number, string, string];
export type UnicodeCategory = "all" | "math" | "greek" | "arrows" | "superscript" | "subscript" | "currency" | "punctuation" | "letters" | "numbers" | "symbols";

// Unicode 17 property ranges. Binary search keeps filtering fast.
function inRanges(code: number, ranges: number[][]): boolean {
  let low = 0, high = ranges.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const [start, end] = ranges[mid];
    if (code < start) high = mid - 1;
    else if (code > end) low = mid + 1;
    else return true;
  }
  return false;
}

const isMath = (code: number) => inRanges(code, mathRanges);

export function inCategory([code, name, category]: UnicodeEntry, filter: UnicodeCategory): boolean {
  switch (filter) {
    case "all": return true;
    case "math": return isMath(code);
    case "greek": return name.includes("GREEK") || inRanges(code, greekRanges);
    case "arrows": return name.includes("ARROW");
    case "superscript": return superscript.has(code);
    case "subscript": return subscript.has(code);
    case "currency": return category === "Sc";
    case "punctuation": return category.startsWith("P");
    case "letters": return category.startsWith("L");
    case "numbers": return category.startsWith("N");
    case "symbols": return category.startsWith("S");
  }
}

export function matchesQuery([code, name]: UnicodeEntry, query: string): boolean {
  const q = query.trim().toUpperCase();
  if (!q) return true;
  if (/^U\+[0-9A-F]+$/.test(q)) return code.toString(16).toUpperCase().padStart(4, "0").startsWith(q.slice(2));
  const terms = (q === "+" ? "PLUS" : q).split(/\s+/);
  return terms.every((term) => name.includes(term) || String.fromCodePoint(code).toUpperCase() === term || ((term === "MATH" || term === "MATHEMATICS") && isMath(code)));
}

/** Sort the common digits 0–9 together, including ¹²³ from Latin-1. */
export function compareCategory(a: UnicodeEntry, b: UnicodeEntry, filter: UnicodeCategory): number {
  const map = filter === "superscript" ? superscript : filter === "subscript" ? subscript : null;
  if (!map) return a[0] - b[0];
  const rank = (code: number) => {
    const base = map.get(code);
    return base != null && base >= 0x30 && base <= 0x39 ? base - 0x30 : 10;
  };
  return rank(a[0]) - rank(b[0]) || a[0] - b[0];
}
