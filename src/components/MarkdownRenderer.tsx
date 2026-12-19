import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function extractHeadings(markdown: string): HeadingItem[] {
  const lines = markdown.split(/\r?\n/);
  const headings: HeadingItem[] = [];
  let inCodeBlock = false;
  const seen = new Map<string, number>();

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (match) {
      const level = match[1].length;
      const rawText = match[2].replace(/`/g, '').replace(/\*\*/g, '').trim();
      const baseSlug = slugify(rawText);
      const count = seen.get(baseSlug) ?? 0;
      seen.set(baseSlug, count + 1);
      const id = count === 0 ? baseSlug : `${baseSlug}-${count}`;
      headings.push({ id, level, text: rawText });
    }
  }
  return headings;
}

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted frames
    }
  };

  return (
    <div className="my-6 rounded-lg border border-[#E7E2D8] bg-[#F4F0E8]/65 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#E7E2D8] bg-[#EFEAE0]/70">
        <span className="font-code text-xs text-[#57534E]">
          {language || 'diagram'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#44403C] hover:text-[#1C1917] rounded hover:bg-[#E7E2D8]/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label="Copy code block"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#14532D]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-code text-[#1C1917]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface MarkdownRendererProps {
  markdown: string;
  onNavigateFile?: (filePath: string) => void;
}

export function MarkdownRenderer({ markdown, onNavigateFile }: MarkdownRendererProps) {
  const lines = markdown.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  const headingSlugCounts = new Map<string, number>();

  const nextHeadingId = (rawText: string) => {
    const clean = rawText.replace(/`/g, '').replace(/\*\*/g, '').trim();
    const base = slugify(clean);
    const count = headingSlugCounts.get(base) ?? 0;
    headingSlugCounts.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  const renderInline = (text: string, keyPrefix: string): React.ReactNode[] => {
    const nodes: React.ReactNode[] = [];
    // Handle <br> tags inside table cells cleanly
    const brParts = text.split(/<br\s*\/?>/gi);
    brParts.forEach((part, brIdx) => {
      if (brIdx > 0) {
        nodes.push(<br key={`${keyPrefix}-br-${brIdx}`} />);
      }
      // Tokenize links, bold, italic, and inline code
      const tokenRegex =
        /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
      let lastIndex = 0;
      let match: RegExpExecArray | null;
      let tokenIdx = 0;

      while ((match = tokenRegex.exec(part)) !== null) {
        if (match.index > lastIndex) {
          nodes.push(part.slice(lastIndex, match.index));
        }
        const token = match[0];
        const tokenKey = `${keyPrefix}-${brIdx}-${tokenIdx++}`;

        if (token.startsWith('[') && token.includes('](')) {
          const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
          if (linkMatch) {
            const label = linkMatch[1];
            const href = linkMatch[2];
            const isInternalChapter =
              href.startsWith('docs/') || href === 'README.md';
            if (isInternalChapter && onNavigateFile) {
              nodes.push(
                <button
                  key={tokenKey}
                  type="button"
                  onClick={() => onNavigateFile(href)}
                  className="text-[#1E3A8A] underline decoration-[#1E3A8A]/35 underline-offset-4 hover:decoration-[#1E3A8A] font-medium cursor-pointer text-left"
                >
                  {renderInline(label, `${tokenKey}-lbl`)}
                </button>
              );
            } else {
              nodes.push(
                <a
                  key={tokenKey}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#1E3A8A] underline decoration-[#1E3A8A]/35 underline-offset-4 hover:decoration-[#1E3A8A]"
                >
                  {renderInline(label, `${tokenKey}-lbl`)}
                </a>
              );
            }
          }
        } else if (token.startsWith('`') && token.endsWith('`')) {
          nodes.push(
            <code
              key={tokenKey}
              className="font-code text-[0.86em] px-1.5 py-0.5 rounded bg-[#F4F0E8] border border-[#E7E2D8] text-[#1C1917]"
            >
              {token.slice(1, -1)}
            </code>
          );
        } else if (token.startsWith('**') && token.endsWith('**')) {
          nodes.push(
            <strong key={tokenKey} className="font-semibold text-[#1C1917]">
              {renderInline(token.slice(2, -2), `${tokenKey}-b`)}
            </strong>
          );
        } else if (token.startsWith('*') && token.endsWith('*')) {
          nodes.push(
            <em key={tokenKey} className="italic text-[#292524]">
              {renderInline(token.slice(1, -1), `${tokenKey}-i`)}
            </em>
          );
        }

        lastIndex = tokenRegex.lastIndex;
      }

      if (lastIndex < part.length) {
        nodes.push(part.slice(lastIndex));
      }
    });

    return nodes;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Blank line
    if (trimmed === '') {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      elements.push(
        <CodeBlock
          key={`code-${i}`}
          language={language}
          code={codeLines.join('\n')}
        />
      );
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      elements.push(
        <hr key={`hr-${i}`} className="my-10 border-t border-[#E7E2D8]" />
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const id = level === 2 || level === 3 ? nextHeadingId(text) : undefined;

      if (level === 1) {
        elements.push(
          <h1
            key={`h1-${i}`}
            className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917] leading-tight mb-6 text-balance"
          >
            {renderInline(text, `h1-${i}`)}
          </h1>
        );
      } else if (level === 2) {
        elements.push(
          <h2
            key={`h2-${i}`}
            id={id}
            className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] mt-12 mb-4 pb-2 border-b border-[#E7E2D8] scroll-mt-24 text-balance"
          >
            {renderInline(text, `h2-${i}`)}
          </h2>
        );
      } else if (level === 3) {
        elements.push(
          <h3
            key={`h3-${i}`}
            id={id}
            className="font-display text-lg font-semibold text-[#1C1917] mt-8 mb-3 scroll-mt-24"
          >
            {renderInline(text, `h3-${i}`)}
          </h3>
        );
      } else {
        elements.push(
          <h4
            key={`h4-${i}`}
            className="text-sm font-semibold text-[#44403C] mt-6 mb-2"
          >
            {renderInline(text, `h4-${i}`)}
          </h4>
        );
      }
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      elements.push(
        <blockquote
          key={`quote-${i}`}
          className="my-6 rounded-lg border border-[#E7E2D8] bg-[#F4F0E8]/70 px-5 py-4 font-editorial text-[15px] leading-relaxed text-[#292524]"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx} className={qIdx > 0 ? 'mt-1.5' : ''}>
              {renderInline(qLine, `q-${i}-${qIdx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // GFM Table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowLine: string) => {
        const stripped = rowLine.trim().replace(/^\|/, '').replace(/\|$/, '');
        return stripped.split('|').map((cell) => cell.trim());
      };

      const headers = parseRow(lines[i]);
      i += 2; // skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      elements.push(
        <div
          key={`table-${i}`}
          className="my-6 overflow-x-auto rounded-lg border border-[#E7E2D8] bg-white/75"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E7E2D8] bg-[#F4F0E8]">
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-[#57534E] whitespace-nowrap"
                  >
                    {renderInline(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E2D8]">
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={rIdx % 2 === 1 ? 'bg-[#FBF9F5]' : 'bg-white/60'}
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-4 py-3 align-top text-[#292524] leading-relaxed tabular-nums"
                    >
                      {renderInline(row[cIdx] ?? '', `td-${i}-${rIdx}-${cIdx}`)}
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

    // Lists (unordered or ordered, supporting 1 level of nested sub-bullets)
    if (/^(\s*)([-*]|\d+\.)\s+/.test(line)) {
      const isOrdered = /^\s*\d+\.\s+/.test(line);
      const listItems: { text: string; children: string[] }[] = [];

      while (i < lines.length) {
        const cur = lines[i];
        if (cur.trim() === '') break;

        const topMatch = /^([-*]|\d+\.)\s+(.+)$/.exec(cur);
        const nestedMatch = /^\s{2,}([-*]|\d+\.)\s+(.+)$/.exec(cur);

        if (topMatch) {
          listItems.push({ text: topMatch[2], children: [] });
          i++;
        } else if (nestedMatch && listItems.length > 0) {
          listItems[listItems.length - 1].children.push(nestedMatch[2]);
          i++;
        } else {
          break;
        }
      }

      const ListTag = isOrdered ? 'ol' : 'ul';
      elements.push(
        <ListTag
          key={`list-${i}`}
          className={`my-4 space-y-2 pl-6 font-editorial text-[15.5px] leading-relaxed text-[#292524] ${
            isOrdered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {listItems.map((item, idx) => (
            <li key={idx} className="pl-1">
              <span>{renderInline(item.text, `li-${i}-${idx}`)}</span>
              {item.children.length > 0 && (
                <ul className="mt-2 space-y-1.5 pl-5 list-disc text-[15px]">
                  {item.children.map((sub, sIdx) => (
                    <li key={sIdx}>
                      {renderInline(sub, `sub-${i}-${idx}-${sIdx}`)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ListTag>
      );
      continue;
    }

    // Paragraph (collect contiguous non-empty, non-block lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === '' ||
        curTrim.startsWith('```') ||
        curTrim.startsWith('#') ||
        curTrim.startsWith('>') ||
        curTrim.startsWith('|') ||
        /^---+$/.test(curTrim) ||
        /^([-*]|\d+\.)\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i++;
    }

    if (paraLines.length > 0) {
      elements.push(
        <p
          key={`p-${i}`}
          className="my-4 font-editorial text-[16px] leading-[1.78] text-[#292524]"
        >
          {renderInline(paraLines.join(' '), `p-${i}`)}
        </p>
      );
    } else {
      i++;
    }
  }

  return <article className="max-w-[74ch]">{elements}</article>;
}
