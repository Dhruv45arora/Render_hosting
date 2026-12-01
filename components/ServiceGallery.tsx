"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { mediaUrl } from "@/lib/media-url";

export type GalleryImage = { src: string; alt: string };

type Props = {
  images: GalleryImage[];
  title?: string;
  subtitle?: string;
  /** How many mosaic cells to show before “View all” (default 7). */
  previewCount?: number;
};

function canUseNextImage(src: string) {
  return (src.startsWith("/") && !src.startsWith("//") && !src.startsWith("/uploads/")) || src.startsWith("https://");
}

export default function ServiceGallery({
  images,
  title = "Photo gallery",
  subtitle = "Reference photos of vehicle classes and trip context — confirm the exact unit when you book.",
  previewCount = 7,
}: Props) {
  const labelId = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const total = images.length;

  const openAt = useCallback((i: number) => {
    setIndex(i);
    setOpen(true);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  const go = useCallback(
    (delta: number) => {
      if (total < 1) return;
      setIndex((i) => (i + delta + total) % total);
    },
    [total]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close, go]);

  if (total === 0) return null;

  const preview = images.slice(0, Math.min(previewCount, total));
  const extra = Math.max(0, total - preview.length);
  const current = images[Math.min(index, total - 1)];
  const currentSrc = mediaUrl(current.src);

  return (
    <section className="ac-section alt sg-section" aria-labelledby={labelId}>
      <div className="ac-section-head">
        <span className="ac-section-badge">Gallery</span>
        <h2 id={labelId}>{title}</h2>
        <p className="ac-section-sub">{subtitle}</p>
      </div>

      <div className="container sg-mosaic">
        {preview.map((img, i) => {
          const src = mediaUrl(img.src);
          const isFeatured = i === 0;
          const isWide = i === 1 || i === 2;
          const showOverlay = i === preview.length - 1 && extra > 0;
          return (
            <button
              type="button"
              key={`${img.src}-${i}`}
              className={`sg-cell ${isFeatured ? "sg-featured" : ""} ${isWide ? "sg-wide" : ""}`}
              onClick={() => openAt(showOverlay ? 0 : i)}
              aria-label={
                showOverlay ? `View all ${total} photos` : `Open photo ${i + 1} of ${total}: ${img.alt}`
              }
            >
              <span className="sg-frame">
                {canUseNextImage(src) ? (
                  <Image
                    src={src}
                    alt={img.alt}
                    fill
                    sizes={
                      isFeatured
                        ? "(max-width: 700px) 100vw, 66vw"
                        : "(max-width: 700px) 50vw, 33vw"
                    }
                    quality={isFeatured ? 75 : 68}
                    priority={isFeatured}
                    className="sg-img"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt={img.alt} className="sg-img" loading={isFeatured ? "eager" : "lazy"} />
                )}
              </span>
              {showOverlay && (
                <span className="sg-more">
                  View all photos
                  <span className="sg-more-count">{total}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {total > previewCount && (
        <div className="container sg-viewall-wrap">
          <button type="button" className="sg-viewall" onClick={() => openAt(0)}>
            View all {total} photos
          </button>
        </div>
      )}

      {open && (
        <div
          className="sg-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          onClick={close}
        >
          <div
            className="sg-lightbox-inner"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchX.current = e.changedTouches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const start = touchX.current;
              const end = e.changedTouches[0]?.clientX;
              touchX.current = null;
              if (start == null || end == null) return;
              const dx = end - start;
              if (Math.abs(dx) < 48) return;
              go(dx < 0 ? 1 : -1);
            }}
          >
            <button type="button" className="sg-lb-close" onClick={close} aria-label="Close gallery">
              ×
            </button>
            <button type="button" className="sg-lb-nav sg-lb-prev" onClick={() => go(-1)} aria-label="Previous photo">
              ‹
            </button>
            <div className="sg-lb-stage">
              {canUseNextImage(currentSrc) ? (
                <Image
                  src={currentSrc}
                  alt={current.alt}
                  width={1400}
                  height={900}
                  sizes="100vw"
                  quality={80}
                  priority
                  className="sg-lb-img"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={currentSrc} alt={current.alt} className="sg-lb-img" />
              )}
              <p className="sg-lb-cap">{current.alt}</p>
            </div>
            <button type="button" className="sg-lb-nav sg-lb-next" onClick={() => go(1)} aria-label="Next photo">
              ›
            </button>
            <div className="sg-lb-counter" aria-live="polite">
              {index + 1}/{total}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
