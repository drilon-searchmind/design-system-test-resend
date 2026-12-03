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
 * Switch theme with an optional right→left slide (View Transitions API).
 * @param {ThemeId} theme
 */
export function setStoredTheme(theme) {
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

  root.dataset.themeTransition = "slide-rtl";
  const transition = document.startViewTransition(() => {
    applyTheme(resolved);
  });

  void transition.finished.finally(() => {
    delete root.dataset.themeTransition;
  });
}

/** @returns {() => void} */
export function useThemeToggle() {
  const theme = useTheme();
  return useCallback(() => {
    setStoredTheme(theme === "light" ? "dark" : "light");
  }, [theme]);
}
