"use client";

import { useState } from "react";

import { faviconUrl, resolveClientDomain, resolveClientLogoSrc } from "@/lib/crm/client-domain";
import { cn } from "@/lib/utils";

/**
 * Kundelogo: cached favicon via `/api/clients/[id]/logo` (Mongo), ellers Google for
 * ad-hoc hosts / demo fallback, ellers initialer på farvet baggrund.
 *
 * @param {{
 *   client: {
 *     id?: string | null;
 *     slug?: string | null;
 *     name?: string;
 *     logo?: string;
 *     hue?: number;
 *     logoSrc?: string | null;
 *     primaryDomain?: string | null;
 *     domains?: Array<{ domain?: string; isPrimary?: boolean }> | null;
 *     clickUpTaskName?: string | null;
 *   };
 *   fallbackDomains?: Array<{ domain?: string; isPrimary?: boolean }>;
 *   variant?: 'solid' | 'gradient';
 *   className?: string;
 * }} props `className` styrer størrelse, radius og tekststørrelse.
 */
export function ClientLogo({ client, fallbackDomains, variant = "gradient", className }) {
  const domain = resolveClientDomain(client, fallbackDomains);
  const preferred = resolveClientLogoSrc(client, fallbackDomains);
  const [googleFallbackFor, setGoogleFallbackFor] = useState("");
  const [failedFor, setFailedFor] = useState("");
  const [loadedFor, setLoadedFor] = useState("");

  const src =
    googleFallbackFor && preferred && googleFallbackFor === preferred && domain ?
      faviconUrl(domain)
    : preferred;
  const hue = typeof client.hue === "number" ? client.hue : 220;
  const showImage = Boolean(src) && failedFor !== src;
  const loaded = showImage && loadedFor === src;

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border border-border font-semibold text-white",
        loaded && "bg-surface-card",
        className,
      )}
      style={
        loaded ? undefined
        : variant === "solid" ?
          { background: `oklch(62% 0.14 ${hue})` }
        : { background: `linear-gradient(135deg, oklch(62% 0.15 ${hue}), oklch(52% 0.18 ${hue + 28}))` }
      }
      title={domain || undefined}
    >
      <span className={cn(loaded && "invisible")} aria-hidden={loaded}>
        {client.logo ?? String(client.name ?? "?").slice(0, 2).toUpperCase()}
      </span>
      {showImage ?
        // eslint-disable-next-line @next/next/no-img-element -- cached/local or eksternt favicon
        <img
          key={src}
          src={src}
          alt={client.name ? `${client.name} logo` : ""}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={cn("absolute inset-[18%] size-[64%] object-contain", !loaded && "opacity-0")}
          onLoad={(e) => {
            // Google's default globe is 16px — treat as missing.
            if (src.startsWith("http") && e.currentTarget.naturalWidth < 17) {
              setFailedFor(src);
              return;
            }
            setLoadedFor(src);
          }}
          onError={() => {
            // API miss (demo / no session image): fall back to Google when we know the domain.
            if (
              preferred &&
              src === preferred &&
              preferred.startsWith("/api/clients/") &&
              domain &&
              googleFallbackFor !== preferred
            ) {
              setGoogleFallbackFor(preferred);
              return;
            }
            setFailedFor(src);
          }}
        />
      : null}
    </span>
  );
}
