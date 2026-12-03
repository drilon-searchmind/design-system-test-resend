import { extractHeadings } from "@/components/kb/kb-table-of-contents";
import { cn } from "@/lib/utils";

/**
 * Renders markdown-ish or rich-text HTML article bodies.
 * @param {{ bodyMd: string; className?: string }} props
 */
export function KbArticleBody({ bodyMd, className }) {
  if (!bodyMd?.trim()) {
    return <p className="font-sans text-[15px] text-fg-muted">Ingen brødtekst endnu.</p>;
  }

  if (looksLikeHtml(bodyMd)) {
    const withIds = injectHeadingIds(bodyMd);
    return (
      <div
        className={cn("kb-article-content font-sans text-[15px] leading-[1.7] text-fg", className)}
        dangerouslySetInnerHTML={{ __html: withIds }}
      />
    );
  }

  const headings = extractHeadings(bodyMd);
  const headingQueue = [...headings];
  const blocks = parseKbMarkdown(bodyMd);

  return (
    <div className={cn("kb-article-content font-sans text-[15px] leading-[1.7] text-fg", className)}>
      {blocks.map((b, i) => {
        if (b.type === "h2" || b.type === "h3") {
          const next = headingQueue.shift();
          const Tag = b.type;
          return (
            <Tag
              key={i}
              id={next?.id}
              className={
                b.type === "h2" ?
                  "kb-article-h2 mt-8 scroll-mt-24 border-b border-border pb-2 text-[1.15rem] font-semibold tracking-tight text-fg first:mt-0"
                : "kb-article-h3 mt-6 scroll-mt-24 text-[1rem] font-semibold text-fg"
              }
            >
              {renderInline(b.text)}
            </Tag>
          );
        }
        if (b.type === "ul") {
          return (
            <ul key={i} className="my-3 list-disc space-y-1.5 pl-5 text-[15px] text-fg">
              {b.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="my-3.5 text-[15px] leading-[1.7] text-fg">
            {renderInline(b.text)}
          </p>
        );
      })}
    </div>
  );
}

/** @param {string} text */
function looksLikeHtml(text) {
  return /<(?:p|div|h[1-6]|ul|ol|li|br|strong|em|b|i|u)\b/i.test(text);
}

/** @param {string} html */
function injectHeadingIds(html) {
  const seen = new Map();
  return html.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi, (_, level, attrs = "", inner) => {
    const text = inner.replace(/<[^>]+>/g, "").trim();
    const base =
      text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 64) || "sektion";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : `${base}-${n}`;
    const cleanedAttrs = String(attrs).replace(/\s*id=(["']).*?\1/i, "");
    return `<h${level}${cleanedAttrs} id="${id}">${inner}</h${level}>`;
  });
}

/** @param {string} text */
function renderInline(text) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-border-soft bg-surface-muted px-1 py-0.5 text-[0.85em] text-fg"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-fg">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/** @param {string} md */
function parseKbMarkdown(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  /** @type {{ type: 'h2'|'h3'|'p'|'ul'; text?: string; items?: string[] }[]} */
  const blocks = [];
  /** @type {string[]} */
  let para = [];
  /** @type {string[]} */
  let listItems = [];

  const flushPara = () => {
    const t = para.join("\n").trim();
    if (t) blocks.push({ type: "p", text: t });
    para = [];
  };
  const flushList = () => {
    if (listItems.length) blocks.push({ type: "ul", items: [...listItems] });
    listItems = [];
  };

  for (const line of lines) {
    if (line.startsWith("## ")) {
      flushList();
      flushPara();
      blocks.push({ type: "h2", text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith("### ")) {
      flushList();
      flushPara();
      blocks.push({ type: "h3", text: line.slice(4).trim() });
      continue;
    }
    if (/^-\s+/.test(line)) {
      flushPara();
      listItems.push(line.replace(/^-\s+/, "").trim());
      continue;
    }
    if (line.trim() === "") {
      flushList();
      flushPara();
      continue;
    }
    flushList();
    para.push(line);
  }
  flushList();
  flushPara();
  return blocks;
}
