import { expect, it } from "vitest";
import { formatTime, parseTime } from "./videoTime";

it.each([
  [0, "0:00"],
  [75, "1:15"],
  [75.9, "1:15"],
  [3675, "1:01:15"],
])("writes %d seconds as %s and reads it back", (seconds, text) => {
  expect(formatTime(seconds)).toBe(text);
  expect(parseTime(text)).toBe(Math.floor(seconds));
});

it("reads plain seconds and refuses what is no time", () => {
  expect(parseTime(" 90 ")).toBe(90);
  for (const text of ["", "soon", "1:", "1:2:3:4", "-5"])
    expect(parseTime(text)).toBeNull();
});
