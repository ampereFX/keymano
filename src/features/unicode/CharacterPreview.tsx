import { useTranslation } from "react-i18next";
import type { UnicodeEntry } from "./search";

// Font stacks remain useful across desktop platforms; missing glyphs may fall back.
const samples = [
  { label: "System", family: "system-ui, sans-serif" },
  { label: "Georgia", family: 'Georgia, "Times New Roman", serif' },
  { label: "Menlo", family: 'Menlo, Consolas, monospace' },
  { label: "Symbols", family: '"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif' },
];

export function CharacterPreview({ entry }: { entry: UnicodeEntry | undefined }) {
  const { t } = useTranslation("editor");
  return <aside aria-label={t("unicode.preview")} className="min-h-28 w-full shrink-0 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3 sm:w-64">
    <h4 className="text-sm font-semibold">{t("unicode.preview")}</h4>
    {!entry ? <p className="mt-2 text-xs text-[var(--text-muted)]">{t("unicode.previewEmpty")}</p> : <>
      <div className="mt-1 break-words text-xs text-[var(--text-muted)]">{entry[1]} · U+{entry[0].toString(16).toUpperCase().padStart(4, "0")}</div>
      <div className="mt-2 grid grid-cols-4 gap-1">
        {samples.map(({ label, family }) => <div key={label} className="min-w-0 rounded-md bg-[var(--panel)] px-1 py-1 text-center">
          <div className="truncate text-[10px] text-[var(--text-muted)]">{label}</div>
          <div aria-label={`${label}: ${entry[1]}`} className="overflow-hidden text-3xl leading-tight" style={{ fontFamily: family }}>{String.fromCodePoint(entry[0])}</div>
        </div>)}
      </div>
      <p className="mt-2 text-xs text-[var(--text-muted)]">{t("unicode.fontFallback")}</p>
    </>}
  </aside>;
}
