"use client";

import { useCallback, useSyncExternalStore } from "react";

import { THEME_STORAGE_KEY } from "@/lib/theme/constants";

/** @typedef {import('@/lib/theme/constants').ThemeId} ThemeId */

/** @param {unknown} raw @returns {ThemeId} */
function normalizeTheme(raw) {
  return raw === "light" ? "light" : "dark";
}

function subscribeTheme(onStoreChange) {
  const root = document.documentElement;
  const obs = new MutationObserver(() => onStoreChange());
  obs.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("storage", onStoreChange);
  return () => {
    obs.disconnect();
    window.removeEventListener("storage", onStoreChange);
  };
}

function readThemeAttr() {
  return normalizeTheme(document.documentElement.getAttribute("data-theme"));
}

function getThemeSnapshot() {
  if (typeof document === "undefined") return "dark";
  return readThemeAttr();
}

function getServerSnapshot() {
  return "dark";
}

export function useTheme() {
  return useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerSnapshot);
}

/** @param {ThemeId} theme */
function applyTheme(theme) {
  const resolved = normalizeTheme(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, resolved);
  } catch {
    /* ignore */
  }
  document.documentElement.setAttribute("data-theme", resolved);
}

/**
 * Circle origin for the theme reveal (button center preferred).
 * @param {Pick<MouseEvent, 'clientX' | 'clientY' | 'currentTarget'> | null | undefined} event
 * @returns {{ x: number; y: number }}
 */
function resolveThemeOrigin(event) {
  const el = event?.currentTarget;
  if (el && typeof el.getBoundingClientRect === "function") {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  if (event && typeof event.clientX === "number" && typeof event.clientY === "number") {
    return { x: event.clientX, y: event.clientY };
  }
  // Fallback: top-right toggle area
  return { x: Math.max(24, window.innerWidth - 40), y: 40 };
}

/**
 * Switch theme with a circular View Transition from the toggle (Effect.Labs-style).
 * @param {ThemeId} theme
 * @param {Pick<MouseEvent, 'clientX' | 'clientY' | 'currentTarget'> | null} [event]
 */
export function setStoredTheme(theme, event = null) {
  const resolved = normalizeTheme(theme);
  if (typeof document === "undefined") return;

  const current = readThemeAttr();
  if (current === resolved) {
    applyTheme(resolved);
    return;
  }

  const root = document.documentElement;
  const canTransition =
    typeof document.startViewTransition === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!canTransition) {
    applyTheme(resolved);
    return;
  }

  const { x, y } = resolveThemeOrigin(event);
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  root.style.setProperty("--theme-cx", `${x}px`);
  root.style.setProperty("--theme-cy", `${y}px`);
  root.style.setProperty("--theme-r", `${endRadius}px`);
  root.dataset.themeTransition = resolved === "light" ? "circle-to-light" : "circle-to-dark";

  const transition = document.startViewTransition(() => {
    applyTheme(resolved);
  });

  void transition.finished.finally(() => {
    delete root.dataset.themeTransition;
    root.style.removeProperty("--theme-cx");
    root.style.removeProperty("--theme-cy");
    root.style.removeProperty("--theme-r");
  });
}

/** @returns {(event?: Pick<MouseEvent, 'clientX' | 'clientY' | 'currentTarget'>) => void} */
export function useThemeToggle() {
  const theme = useTheme();
  return useCallback(
    (event) => {
      setStoredTheme(theme === "light" ? "dark" : "light", event ?? null);
    },
    [theme],
  );
}
