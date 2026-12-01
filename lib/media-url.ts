/**
 * Resolve site media paths against optional Cloudflare CDN / R2 public base.
 * Origin files under /public/images stay in place; when NEXT_PUBLIC_MEDIA_BASE_URL
 * is unset, paths like "/images/fleet/x.jpg" keep working from the app origin.
 */
export function mediaUrl(src: string | null | undefined): string {
  if (!src) return "";
  if (
    src.startsWith("http://") ||
    src.startsWith("https://") ||
    src.startsWith("data:") ||
    src.startsWith("blob:")
  ) {
    return src;
  }

  const base = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL || "").replace(/\/$/, "");
  if (!base) return src;

  if (src.startsWith("/")) return `${base}${src}`;
  return `${base}/${src}`;
}

/** Absolute URL for schema / OG (falls back to SITE_URL). */
export function absoluteMediaUrl(
  src: string | null | undefined,
  siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://aroracars.com"
): string {
  const resolved = mediaUrl(src);
  if (!resolved) return siteUrl;
  if (resolved.startsWith("http://") || resolved.startsWith("https://") || resolved.startsWith("data:")) {
    return resolved;
  }
  const origin = siteUrl.replace(/\/$/, "");
  return resolved.startsWith("/") ? `${origin}${resolved}` : `${origin}/${resolved}`;
}
