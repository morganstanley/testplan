import React from "react";

import { NAV_ENTRY_DISPLAY_DATA } from "../defaults";
import {
  formatSeconds,
  formatMilliseconds,
  formatShortDuration,
  getNavEntryDisplayData,
  calcElapsedTime,
  calcExecutionTime,
} from "../utils";

describe("Common/utils", () => {
  describe("getNavEntryDisplayData", () => {
    it("returns an empty object when given an empty object.", () => {
      const displayData = getNavEntryDisplayData({});

      for (const attribute of NAV_ENTRY_DISPLAY_DATA) {
        expect(Object.hasOwn(displayData, attribute)).toBeFalsy();
      }
    });

    it("returns an object with the expected keys when given an object with them.", () => {
      let index = 0;
      let entry: Record<string, unknown> = {};
      for (const attribute of NAV_ENTRY_DISPLAY_DATA) {
        entry[attribute] = index;
        index++;
      }
      entry["unknown"] = index;

      const displayData = getNavEntryDisplayData(entry);
      for (const attribute of NAV_ENTRY_DISPLAY_DATA) {
        expect(displayData[attribute]).toEqual(entry[attribute]);
      }
    });
  });

  describe("formatMilliseconds, formatSeconds and formatShortDuration", () => {
    it("returns s.SSS if the input is just less than a second", () => {
      const ms = 999;
      let millisecondsFormatted = formatMilliseconds(ms);
      let secondsFormatted = formatSeconds(ms / 1000);
      let shortFormatted = formatShortDuration(ms);
      expect(millisecondsFormatted).toEqual("0.999s");
      expect(secondsFormatted).toEqual("0.999s");
      expect(shortFormatted).toEqual("1.0s");
    });

    it("returns s.SSS if the input is whole seconds and zero milliseconds", () => {
      const ms = 0;
      const s = 59000;
      const millisecondsInput = s + ms;
      let millisecondsFormatted = formatMilliseconds(millisecondsInput);
      let secondsFormatted = formatSeconds(millisecondsInput / 1000);
      let shortFormatted = formatShortDuration(millisecondsInput);
      expect(millisecondsFormatted).toEqual("59.000s");
      expect(secondsFormatted).toEqual("59.000s");
      expect(shortFormatted).toEqual("59.0s");
    });

    it("returns s.SSS if the input is just less than a minute", () => {
      const ms = 999;
      const s = 59000;
      const millisecondsInput = s + ms;
      let millisecondsFormatted = formatMilliseconds(millisecondsInput);
      let secondsFormatted = formatSeconds(millisecondsInput / 1000);
      let shortFormatted = formatShortDuration(millisecondsInput);
      expect(millisecondsFormatted).toEqual("59.999s");
      expect(secondsFormatted).toEqual("59.999s");
      expect(shortFormatted).toEqual("1m");
    });

    it("returns m s.SSS if the input is less than an hour", () => {
      const ms = 999;
      const s = 59000;
      const m = 3540000;
      const millisecondsInput = m + s + ms;
      let millisecondsFormatted = formatMilliseconds(millisecondsInput);
      let secondsFormatted = formatSeconds(millisecondsInput / 1000);
      let shortFormatted = formatShortDuration(millisecondsInput);
      expect(millisecondsFormatted).toEqual("59m 59.999s");
      expect(secondsFormatted).toEqual("59m 59.999s");
      expect(shortFormatted).toEqual("1h");
    });

    it("returns h m s.SSS if the input is at least an hour", () => {
      const ms = 999;
      const s = 59000;
      const m = 3540000;
      const h = 32400000;
      const millisecondsInput = h + m + s + ms;
      let millisecondsFormatted = formatMilliseconds(millisecondsInput);
      let secondsFormatted = formatSeconds(millisecondsInput / 1000);
      let shortFormatted = formatShortDuration(millisecondsInput);
      expect(millisecondsFormatted).toEqual("9h 59m 59.999s");
      expect(secondsFormatted).toEqual("9h 59m 59.999s");
      expect(shortFormatted).toEqual("10h");
    });

    it("returns h m s.SSS if the input is at least an hour and zero minutes", () => {
      const ms = 999;
      const s = 59000;
      const m = 0;
      const h = 212400000;
      const millisecondsInput = h + m + s + ms;
      let millisecondsFormatted = formatMilliseconds(millisecondsInput);
      let secondsFormatted = formatSeconds(millisecondsInput / 1000);
      let shortFormatted = formatShortDuration(millisecondsInput);
      expect(millisecondsFormatted).toEqual("59h 0m 59.999s");
      expect(secondsFormatted).toEqual("59h 0m 59.999s");
      expect(shortFormatted).toEqual("59h:1m");
    });
  });

  describe("calcElapsedTime", () => {
    it("returns elapsed time from the last interval", () => {
      const timerField = [{ start: 1.0, end: 3.5 }];
      expect(calcElapsedTime(timerField)).toEqual(2500);
    });

    it("uses the last interval when multiple are present", () => {
      const timerField = [
        { start: 1.0, end: 2.0 },
        { start: 10.0, end: 14.0 },
      ];
      expect(calcElapsedTime(timerField)).toEqual(4000);
    });

    it("returns null when end is null", () => {
      const timerField = [{ start: 1.0, end: null }];
      expect(calcElapsedTime(timerField)).toBeNull();
    });

    it("returns null for null input", () => {
      expect(calcElapsedTime(null)).toBeNull();
    });

    it("returns null for undefined input", () => {
      expect(calcElapsedTime(undefined)).toBeNull();
    });

    it("returns null for empty array", () => {
      expect(calcElapsedTime([])).toBeNull();
    });
  });

  describe("calcExecutionTime", () => {
    it("returns elapsed time from entry timer run field", () => {
      const entry = { timer: { run: [{ start: 1.0, end: 3.0 }] } };
      expect(calcExecutionTime(entry)).toEqual(2000);
    });

    it("returns null when timer is missing", () => {
      expect(calcExecutionTime({})).toBeNull();
    });

    it("returns null when run has null end", () => {
      const entry = { timer: { run: [{ start: 1.0, end: null }] } };
      expect(calcExecutionTime(entry)).toBeNull();
    });
  });
});
