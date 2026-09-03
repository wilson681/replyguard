import { describe, expect, it } from "vitest";

import {
  getZonedDateTimeParts,
  tomorrowMorning,
  zonedDateTimeToDate,
} from "@/lib/time";

const timezone = "Asia/Kuala_Lumpur";

describe("business timezone date helpers", () => {
  it("converts a custom Kuala Lumpur wall-clock time to the correct instant", () => {
    const value = zonedDateTimeToDate(
      { year: 2026, month: 9, day: 4, hour: 9, minute: 30 },
      timezone,
    );

    expect(value.toISOString()).toBe("2026-09-04T01:30:00.000Z");
    expect(getZonedDateTimeParts(value, timezone)).toEqual({
      year: 2026,
      month: 9,
      day: 4,
      hour: 9,
      minute: 30,
    });
  });

  it("always resolves tomorrow morning to 09:00 in the business timezone", () => {
    const value = tomorrowMorning(new Date("2026-09-03T18:00:00.000Z"), timezone);

    expect(getZonedDateTimeParts(value, timezone)).toEqual({
      year: 2026,
      month: 9,
      day: 5,
      hour: 9,
      minute: 0,
    });
  });
});
