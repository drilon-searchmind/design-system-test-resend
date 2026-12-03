"use client";

import { useCallback, useEffect, useState } from "react";

import { databaseApiQuery } from "@/lib/crm/database-api-query";

export const MEETING_DRAFTS_CHANGED_EVENT = "crm-meeting-drafts-changed";

/** Notify top bar / sidebar / banners to refresh pending counts. */
export function notifyMeetingDraftsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MEETING_DRAFTS_CHANGED_EVENT));
}

/**
 * Pending draft count for the logged-in user (author-only).
 * Refreshes on focus, every 60s, and on MEETING_DRAFTS_CHANGED_EVENT.
 *
 * @param {{ clientId?: string; enabled?: boolean }} [opts]
 */
export function useMeetingDraftsCount(opts = {}) {
  const clientId = opts.clientId ? String(opts.clientId) : "";
  const enabled = opts.enabled !== false;
  const [count, setCount] = useState(0);
  const [clientName, setClientName] = useState(/** @type {string | null} */ (null));
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    if (!enabled) return;
    try {
      const qs = new URLSearchParams(databaseApiQuery());
      if (clientId) qs.set("clientId", clientId);
      const res = await fetch(`/api/meeting-drafts/count?${qs}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCount(0);
        setClientName(null);
        return;
      }
      setCount(typeof data.count === "number" ? data.count : 0);
      setClientName(typeof data.clientName === "string" ? data.clientName : null);
    } catch {
      setCount(0);
      setClientName(null);
    } finally {
      setReady(true);
    }
  }, [clientId, enabled]);

  useEffect(() => {
    if (!enabled) return;
    void load();

    function onFocus() {
      void load();
    }
    function onVisibility() {
      if (document.visibilityState === "visible") onFocus();
    }
    function onChanged() {
      void load();
    }

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(MEETING_DRAFTS_CHANGED_EVENT, onChanged);
    const timer = window.setInterval(() => {
      void load();
    }, 60_000);

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(MEETING_DRAFTS_CHANGED_EVENT, onChanged);
      window.clearInterval(timer);
    };
  }, [enabled, load]);

  return { count, clientName, ready, refresh: load };
}
