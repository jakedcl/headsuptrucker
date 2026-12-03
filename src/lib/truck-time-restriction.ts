/**
 * Time-of-day truck restrictions (e.g. NYCDOT no-through-trucks daytime bans).
 * Times are evaluated in the facility's configured IANA zone (NYC uses America/New_York).
 */

export type TruckTimeWindow = {
  startMinutes: number;
  endMinutes: number;
  timeZone: string;
  label: string;
};

/** NYCDOT 34th St-style daytime through-truck ban (crossing limits + curated facilities). */
export const DEFAULT_DAYTIME_NO_THROUGH_TRUCKS: TruckTimeWindow = {
  startMinutes: 11 * 60,
  endMinutes: 18 * 60,
  timeZone: "America/New_York",
  label: "11:00am–6:00pm",
};

const BETWEEN_HOURS_RE =
  /between\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+and\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;

function parseClockPart(hour: string, minute: string | undefined, meridiem: string | undefined, fallbackMeridiem?: "am" | "pm"): number | null {
  let h = Number(hour);
  const m = minute ? Number(minute) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || m < 0 || m > 59 || h < 0 || h > 12) return null;
  const mer = (meridiem || fallbackMeridiem || "").toLowerCase();
  if (mer === "pm" && h < 12) h += 12;
  if (mer === "am" && h === 12) h = 0;
  if (!meridiem && !fallbackMeridiem && h <= 12 && h >= 1) {
    // Bare hours without am/pm — reject rather than guess.
    if (h < 12) return null;
  }
  if (h > 23) return null;
  return h * 60 + m;
}

function formatMinutes(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const mer = h24 >= 12 ? "pm" : "am";
  let h = h24 % 12;
  if (h === 0) h = 12;
  return m ? `${h}:${String(m).padStart(2, "0")}${mer}` : `${h}${mer}`;
}

/** Parse agency text like “No Through Trucks Between 11:00am and 6:00pm”. */
export function parseTruckTimeWindowFromText(
  text: string | null | undefined,
  timeZone = "America/New_York",
): TruckTimeWindow | null {
  if (!text?.trim()) return null;
  const match = text.match(BETWEEN_HOURS_RE);
  if (!match) return null;
  const [, h1, m1, mer1, h2, m2, mer2] = match;
  const start = parseClockPart(h1, m1, mer1, "am");
  const end = parseClockPart(h2, m2, mer2, "pm");
  if (start == null || end == null || start >= end) return null;
  return {
    startMinutes: start,
    endMinutes: end,
    timeZone,
    label: `${formatMinutes(start)}–${formatMinutes(end)}`,
  };
}

export function resolveTruckTimeWindow(input: {
  daytimeNoThroughTrucks?: boolean;
  restrictionNote?: string | null;
  timeZone?: string;
}): TruckTimeWindow | null {
  if (input.daytimeNoThroughTrucks) {
    return { ...DEFAULT_DAYTIME_NO_THROUGH_TRUCKS, timeZone: input.timeZone || DEFAULT_DAYTIME_NO_THROUGH_TRUCKS.timeZone };
  }
  return parseTruckTimeWindowFromText(input.restrictionNote, input.timeZone || "America/New_York");
}

/** Minutes since local midnight in `timeZone` for `when`. */
export function localMinutesSinceMidnight(when: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(when);
  const hour = Number(parts.find(p => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find(p => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function isTimeRestrictionActive(window: TruckTimeWindow, when: Date): boolean {
  const now = localMinutesSinceMidnight(when, window.timeZone);
  return now >= window.startMinutes && now < window.endMinutes;
}

export function formatTruckTimeWindow(window: TruckTimeWindow): string {
  return `${window.label} (${window.timeZone.replace("America/", "").replace("_", " ")} time)`;
}

export type CrossingLimitConflict = "danger" | "caution" | "ok" | "unknown";

/** Map styling helper for NYCDOT crossing-limit segments. */
export function crossingLimitConflict(
  props: { noThroughTrucksDaytime?: boolean; restrictionText?: string | null },
  vehicle: { commercial: boolean; widthInches: number | null },
  widthLimitInches: number | null | undefined,
  now = new Date(),
): CrossingLimitConflict {
  const width = vehicle.widthInches;
  let worst: CrossingLimitConflict = "unknown";
  const rank: Record<CrossingLimitConflict, number> = { danger: 3, caution: 2, unknown: 1, ok: 0 };
  const bump = (next: CrossingLimitConflict) => {
    if (rank[next] > rank[worst]) worst = next;
  };

  if (width != null && widthLimitInches != null) bump(width >= widthLimitInches ? "danger" : "ok");
  const window = resolveTruckTimeWindow({
    daytimeNoThroughTrucks: props.noThroughTrucksDaytime,
    restrictionNote: props.restrictionText,
  });
  if (window && vehicle.commercial) {
    bump(isTimeRestrictionActive(window, now) ? "danger" : "caution");
  }
  return worst;
}