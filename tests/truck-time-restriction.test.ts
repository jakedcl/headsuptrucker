import assert from "node:assert/strict";
import test from "node:test";
import { evaluateFacility, type FacilityLimits } from "../src/lib/facility-status";
import {
  crossingLimitConflict,
  isTimeRestrictionActive,
  parseTruckTimeWindowFromText,
  resolveTruckTimeWindow,
} from "../src/lib/truck-time-restriction";

const street34: FacilityLimits = {
  id: "crossing-34th-street",
  name: "34th Street",
  kind: "road",
  restrictionNote: "No Through Trucks Between 11:00am and 6:00pm",
  daytimeNoThroughTrucks: true,
};

const noonNy = new Date("2026-12-03T17:00:00.000Z"); // 12:00pm America/New_York (EST)
const morningNy = new Date("2026-12-03T15:30:00.000Z"); // 10:30am NY

test("NYCDOT 34th St through-truck window parses from posted text", () => {
  const window = resolveTruckTimeWindow({ restrictionNote: street34.restrictionNote });
  assert.ok(window);
  assert.equal(window.startMinutes, 11 * 60);
  assert.equal(window.endMinutes, 18 * 60);
  assert.equal(window.timeZone, "America/New_York");
  assert.equal(parseTruckTimeWindowFromText("No Through Trucks Between 11:00am and 6:00pm")?.label, "11am–6pm");
});

test("commercial vehicle on 34th St is blocked during posted hours", () => {
  assert.equal(isTimeRestrictionActive(resolveTruckTimeWindow(street34)!, noonNy), true);
  const during = evaluateFacility(
    street34,
    { heightInches: 120, widthInches: null, weightTons: null, commercial: true },
    { now: noonNy },
  );
  assert.equal(during.status, "danger");
  assert.ok(during.reasons.some(r => r.label === "Through trucks" && r.status === "danger"));
  assert.notEqual(during.summary, "Looks OK for what we know");
});

test("commercial vehicle on 34th St shows hours outside the ban", () => {
  assert.equal(isTimeRestrictionActive(resolveTruckTimeWindow(street34)!, morningNy), false);
  const outside = evaluateFacility(
    street34,
    { heightInches: 120, widthInches: null, weightTons: null, commercial: true },
    { now: morningNy },
  );
  assert.equal(outside.status, "caution");
  assert.ok(outside.reasons.some(r => r.label === "Through trucks" && r.status === "caution"));
});

test("crossing-limit segments flag truck time conflicts for commercial vehicles", () => {
  const active = crossingLimitConflict(
    {
      noThroughTrucksDaytime: true,
      restrictionText: "No Through Trucks Between 11:00am and 6:00pm",
    },
    { commercial: true, widthInches: null },
    null,
    noonNy,
  );
  assert.equal(active, "danger");
  const quiet = crossingLimitConflict(
    {
      noThroughTrucksDaytime: true,
      restrictionText: "No Through Trucks Between 11:00am and 6:00pm",
    },
    { commercial: true, widthInches: null },
    null,
    morningNy,
  );
  assert.equal(quiet, "caution");
});