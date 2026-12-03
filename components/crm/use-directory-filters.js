"use client";

import { useEffect, useState } from "react";

import { cloneFilterRules } from "@/lib/crm/advanced-filter";
import { loadLastFilterState, saveLastFilterState } from "@/lib/crm/filter-presets";

/**
 * Hydrate + persist advanced filter rules for a directory scope.
 *
 * @param {{
 *   scope: string;
 *   defaultRules?: import('@/lib/crm/advanced-filter').FilterRule[];
 *   quickFilterDefault?: string;
 * }} opts
 */
export function useDirectoryFilters({ scope, defaultRules = [], quickFilterDefault = "all" }) {
  const [q, setQ] = useState("");
  const [quickFilter, setQuickFilter] = useState(quickFilterDefault);
  const [filterRules, setFilterRules] = useState(
    /** @type {import('@/lib/crm/advanced-filter').FilterRule[]} */ ([]),
  );
  const [filtersHydrated, setFiltersHydrated] = useState(false);

  useEffect(() => {
    const last = loadLastFilterState(scope);
    if (last?.rules?.length) {
      setFilterRules(last.rules);
      if (typeof last.q === "string") setQ(last.q);
      if (typeof last.quickFilter === "string") setQuickFilter(last.quickFilter);
    } else if (defaultRules.length) {
      setFilterRules(cloneFilterRules(defaultRules));
    }
    setFiltersHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate once per scope
  }, [scope]);

  useEffect(() => {
    if (!filtersHydrated) return;
    saveLastFilterState(scope, {
      rules: filterRules,
      quickFilter,
      q,
    });
  }, [filtersHydrated, filterRules, quickFilter, q, scope]);

  return {
    q,
    setQ,
    quickFilter,
    setQuickFilter,
    filterRules,
    setFilterRules,
    filtersHydrated,
  };
}
