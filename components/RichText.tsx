import type { ReactNode } from "react";

/**
 * Renders SEO/copy for customers:
 * - HTML strings (<a>, <strong>, …) → real markup (never show raw tags)
 * - Markdown-style [label](/path) → links
 * - Plain text → as-is
 */
function linkifyMarkdown(text: string): ReactNode[] {
  const re = /\[([^\]]+)\]\((https:\/\/tirupati-technologies\.com[^)\s]*|\/[a-z0-9\-/]+)\)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    nodes.push(
      <a key={i++} className="inline-link" href={match[2]}>
        {match[1]}
      </a>
    );
    last = match.index + match[0].length;
  }
  if (nodes.length === 0) return [text];
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function looksLikeHtml(text: string) {
  return /<\/?[a-z][\s\S]*>/i.test(text);
}

export default function RichText({
  text,
  as = "div",
  className,
}: {
  text: string;
  as?: "div" | "p" | "span";
  className?: string;
}) {
  const value = text || "";
  if (!value) return null;

  if (looksLikeHtml(value)) {
    const html = /<(p|div|ul|ol|h\d)\b/i.test(value) ? value : as === "span" ? value : `<p>${value}</p>`;
    if (as === "span") {
      return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    if (as === "p") {
      return <p className={className} dangerouslySetInnerHTML={{ __html: value }} />;
    }
    return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  }

  const nodes = linkifyMarkdown(value);
  if (as === "span") return <span className={className}>{nodes}</span>;
  if (as === "p") return <p className={className}>{nodes}</p>;
  return <div className={className}>{nodes}</div>;
}
