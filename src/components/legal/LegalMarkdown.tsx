import React, { useMemo } from "react";

/**
 * Minimal, dependency-free renderer for the legal document bodies.
 *
 * The documents are authored as a small, fixed subset of Markdown (headings, paragraphs,
 * bullet lists, simple tables, bold, inline code, horizontal rules). A full Markdown engine
 * would be a new dependency and a new HTML-injection surface for text that is already under
 * our control, so this renders that subset directly into React elements — no
 * dangerouslySetInnerHTML anywhere.
 */

type Inline = React.ReactNode;

const renderInline = (text: string, keyPrefix: string): Inline[] => {
  const nodes: Inline[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${i}`}
          className="font-semibold text-foreground dark:text-white"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground dark:bg-white/[0.08] dark:text-white/90"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
    i += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [text];
};

const splitTableRow = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

const isTableDivider = (line: string): boolean => /^\|?[\s:-]+\|[\s|:-]*$/.test(line.trim());

export const LegalMarkdown: React.FC<{ body: string; className?: string }> = ({
  body,
  className = "",
}) => {
  const blocks = useMemo(() => {
    const lines = body.replace(/\r\n/g, "\n").split("\n");
    const out: React.ReactNode[] = [];

    let paragraph: string[] = [];
    let list: string[] = [];
    let key = 0;

    const flushParagraph = () => {
      if (paragraph.length === 0) return;
      const text = paragraph.join(" ").trim();
      paragraph = [];
      if (text === "") return;
      out.push(
        <p key={`p-${key++}`} className="leading-relaxed text-muted-foreground dark:text-white/75">
          {renderInline(text, `p-${key}`)}
        </p>
      );
    };

    const flushList = () => {
      if (list.length === 0) return;
      const items = list;
      list = [];
      out.push(
        <ul key={`ul-${key++}`} className="ml-1 space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={idx}
              className="flex gap-2.5 leading-relaxed text-muted-foreground dark:text-white/75"
            >
              <span
                aria-hidden
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70 dark:bg-[#f28482]"
              />
              <span>{renderInline(item, `li-${key}-${idx}`)}</span>
            </li>
          ))}
        </ul>
      );
    };

    const flushAll = () => {
      flushParagraph();
      flushList();
    };

    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i];
      const line = raw.trimEnd();
      const trimmed = line.trim();

      if (trimmed === "") {
        flushAll();
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        flushAll();
        out.push(<hr key={`hr-${key++}`} className="my-6 border-border/60 dark:border-white/[0.1]" />);
        continue;
      }

      const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed);
      if (heading) {
        flushAll();
        const level = heading[1].length;
        const text = heading[2];
        const sizes: Record<number, string> = {
          1: "font-display text-2xl sm:text-3xl font-bold tracking-tight mt-2",
          2: "font-display text-lg sm:text-xl font-semibold tracking-tight mt-7",
          3: "text-base font-semibold mt-5",
          4: "text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground dark:text-white/60 mt-4",
        };
        const Tag = (`h${Math.min(level + 1, 6)}` as unknown) as keyof JSX.IntrinsicElements;
        out.push(
          <Tag
            key={`h-${key++}`}
            className={`${sizes[level]} ${level < 4 ? "text-foreground dark:text-white" : ""}`}
          >
            {renderInline(text, `h-${key}`)}
          </Tag>
        );
        continue;
      }

      if (trimmed.startsWith("|") && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
        flushAll();
        const header = splitTableRow(trimmed);
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().startsWith("|")) {
          rows.push(splitTableRow(lines[j]));
          j += 1;
        }
        i = j - 1;

        out.push(
          <div
            key={`t-${key++}`}
            className="my-4 overflow-x-auto rounded-xl border border-border/60 dark:border-white/[0.12]"
          >
            <table className="w-full border-collapse text-sm">
              <thead className="bg-muted/50 dark:bg-white/[0.05]">
                <tr>
                  {header.map((cell, idx) => (
                    <th
                      key={idx}
                      className="px-3 py-2.5 text-left font-semibold text-foreground dark:text-white"
                      scope="col"
                    >
                      {renderInline(cell, `th-${key}-${idx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="border-t border-border/50 dark:border-white/[0.08]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2.5 align-top text-muted-foreground dark:text-white/75"
                      >
                        {renderInline(cell, `td-${key}-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
      if (bullet) {
        flushParagraph();
        list.push(bullet[1]);
        continue;
      }

      const numbered = /^\d+\.\s+(.*)$/.exec(trimmed);
      if (numbered) {
        flushParagraph();
        list.push(numbered[1]);
        continue;
      }

      if (list.length > 0 && /^\s{2,}\S/.test(raw)) {
        list[list.length - 1] = `${list[list.length - 1]} ${trimmed}`;
        continue;
      }

      flushList();
      paragraph.push(trimmed);
    }

    flushAll();
    return out;
  }, [body]);

  return <div className={`space-y-3 ${className}`}>{blocks}</div>;
};

export default LegalMarkdown;
