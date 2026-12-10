import { describe, expect, it } from "vitest";
import { compareCategory, inCategory, matchesQuery, type UnicodeEntry } from "./search";

const entry = (char: string, name: string, category = "Sm"): UnicodeEntry => [char.codePointAt(0)!, name, category];
describe("Unicode browser filtering", () => {
  it("uses Unicode math properties, including non-Sm math characters", () => {
    expect(inCategory(entry("±", "PLUS-MINUS SIGN"), "math")).toBe(true);
    expect(inCategory(entry("ϕ", "GREEK PHI SYMBOL", "Ll"), "math")).toBe(true);
    expect(inCategory(entry("A", "LATIN CAPITAL LETTER A", "Lu"), "math")).toBe(false);
  });
  it("finds Greek script and mathematical Greek variants", () => {
    expect(inCategory(entry("Δ", "GREEK CAPITAL LETTER DELTA", "Lu"), "greek")).toBe(true);
    expect(inCategory(entry("𝚫", "MATHEMATICAL BOLD CAPITAL DELTA", "Lu"), "greek")).toBe(true);
    expect(inCategory(entry("A", "LATIN CAPITAL LETTER A", "Lu"), "greek")).toBe(false);
  });
  it("groups superscripts and subscripts across blocks and sorts digits", () => {
    const digits = [entry("³", "SUPERSCRIPT THREE", "No"), entry("⁰", "SUPERSCRIPT ZERO", "No"), entry("¹", "SUPERSCRIPT ONE", "No"), entry("²", "SUPERSCRIPT TWO", "No")];
    expect(digits.every((e) => inCategory(e, "superscript"))).toBe(true);
    expect(digits.sort((a,b) => compareCategory(a,b,"superscript")).map((e) => String.fromCodePoint(e[0])).join("")).toBe("⁰¹²³");
    expect(inCategory(entry("₅", "SUBSCRIPT FIVE", "No"), "subscript")).toBe(true);
    expect(inCategory(entry("ʰ", "MODIFIER LETTER SMALL H", "Lm"), "superscript")).toBe(true);
  });
  it("searches names and explicit code points without matching arbitrary hex digits", () => {
    expect(matchesQuery(entry("±", "PLUS-MINUS SIGN"), "+")).toBe(true);
    expect(matchesQuery(entry("±", "PLUS-MINUS SIGN"), "U+00B1")).toBe(true);
    expect(matchesQuery(entry("A", "LATIN CAPITAL LETTER A", "Lu"), "1")).toBe(false);
  });
});
