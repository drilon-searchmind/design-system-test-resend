import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { addBusinessDays, addBusinessDaysIso } from "./date-business.js";

describe("addBusinessDays", () => {
  it("skips weekends when adding 5 weekdays from Friday", () => {
    // 2026-12-04 is a Friday
    const d = addBusinessDays("2026-12-04T12:00:00.000Z", 5);
    assert.equal(d.toISOString().slice(0, 10), "2026-12-11");
  });

  it("returns ISO date for default 5 weekdays", () => {
    const iso = addBusinessDaysIso("2026-12-01T12:00:00.000Z", 5);
    // Tue + 5 weekdays = next Tuesday
    assert.equal(iso, "2026-12-08");
  });
});
