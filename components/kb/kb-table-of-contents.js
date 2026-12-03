import { cn } from "@/lib/utils";

/**
 * @param {{ bodyMd: string; className?: string }} props
 */
export function KbTableOfContents({ bodyMd, className }) {
  const items = extractHeadings(bodyMd);
  if (items.length < 2) return null;

  return (
    <nav
      aria-label="Indholdsfortegnelse"
      className={cn("rounded-lg border border-border bg-surface-muted/40 px-4 py-3", className)}
    >
      <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-soft">
        Indhold
      </p>
      <ol className="mt-2 space-y-1.5 font-sans text-[13px]">
        {items.map((item) => (
          <li key={item.id} className={item.level === 3 ? "pl-3" : undefined}>
            <a
              href={`#${item.id}`}
              className="text-agency-brand underline-offset-2 hover:underline"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * @param {string} bodyMd
 * @returns {{ id: string; text: string; level: 2 | 3 }[]}
 */
export function extractHeadings(bodyMd) {
  if (!bodyMd?.trim()) return [];
  /** @type {{ id: string; text: string; level: 2 | 3 }[]} */
  const items = [];
  const seen = new Map();

  if (looksLikeHtml(bodyMd)) {
    const re = /<h([23])[^>]*>(.*?)<\/h\1>/gi;
    let m;
    while ((m = re.exec(bodyMd)) !== null) {
      const level = /** @type {2 | 3} */ (Number(m[1]));
      const text = stripTags(m[2]).trim();
      if (!text) continue;
      items.push({ id: uniqueId(slugify(text), seen), text, level });
    }
    return items;
  }

  for (const line of bodyMd.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      if (text) items.push({ id: uniqueId(slugify(text), seen), text, level: 2 });
    } else if (line.startsWith("### ")) {
      const text = line.slice(4).trim();
      if (text) items.push({ id: uniqueId(slugify(text), seen), text, level: 3 });
    }
  }
  return items;
}

/** @param {string} text */
function looksLikeHtml(text) {
  return /<(?:p|div|h[1-6]|ul|ol|li|br|strong|em|b|i|u)\b/i.test(text);
}

/** @param {string} html */
function stripTags(html) {
  return html.replace(/<[^>]+>/g, "");
}

/** @param {string} text */
function slugify(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64) || "sektion";
}

/** @param {string} base @param {Map<string, number>} seen */
function uniqueId(base, seen) {
  const n = (seen.get(base) ?? 0) + 1;
  seen.set(base, n);
  return n === 1 ? base : `${base}-${n}`;
}
