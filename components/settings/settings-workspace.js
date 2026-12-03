"use client";

import { StickyPageHeader } from "@/components/crm/sticky-page-header";
import { useSession } from "next-auth/react";
import { useState } from "react";

import { DataSourcePreference } from "@/components/settings/data-source-preference";
import { DensityPreference } from "@/components/settings/density-preference";
import { ThemePreference } from "@/components/settings/theme-preference";
import { SettingsAgencySection } from "@/components/settings/settings-agency-section";
import { SettingsAdminSection } from "@/components/settings/settings-admin-section";
import { SettingsPermissionsPanel } from "@/components/settings/settings-permissions-panel";
import { SettingsClickUpSyncSection } from "@/components/settings/settings-clickup-sync-section";
import { PulseSegmentedControl } from "@/components/pulse/pulse-segmented-control";
import { tallyEyebrow } from "@/lib/ui/tally-chrome";

const SETTINGS_TABS = [
  { id: "general", label: "Generelt" },
  { id: "beregninger", label: "Beregninger" },
  { id: "clickup", label: "ClickUp sync" },
  { id: "roller", label: "Roller og rettigheder" },
];

export function SettingsWorkspace() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.isAdmin === true;
  const [tab, setTab] = useState("general");

  const visibleTabs = isAdmin ? SETTINGS_TABS : SETTINGS_TABS.filter((t) => t.id === "general" || t.id === "roller");

  return (
    <div className="flex flex-col gap-8">
      <StickyPageHeader className="border-b border-border pb-6">
        <p className={tallyEyebrow}>◇ settings</p>
        <h1 className="mt-2 text-[clamp(1.75rem,3vw,2.25rem)] font-semibold tracking-[-0.03em] text-fg">
          Indstillinger
        </h1>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-fg-muted">
          Vælg hvordan dashboards og moduler henter data — fra den tilsluttede database eller den indbyggede
          eksempelpakke.
        </p>
      </StickyPageHeader>

      {visibleTabs.length > 1 ?
        <PulseSegmentedControl active={tab} onChange={setTab} tabs={visibleTabs} className="max-w-xl" />
      : null}

      {tab === "beregninger" && isAdmin ?
        <SettingsAgencySection />
      : tab === "clickup" && isAdmin ?
        <SettingsClickUpSyncSection />
      : tab === "roller" ?
        <SettingsPermissionsPanel />
      : <>
          <ThemePreference />
          <DensityPreference />
          <DataSourcePreference />
          {isAdmin ? <SettingsAdminSection /> : null}
        </>
      }
    </div>
  );
}
