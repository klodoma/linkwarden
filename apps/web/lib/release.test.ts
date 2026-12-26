import { expect, it } from "vitest";
import readRelease from "./release";

const commit = "a5eb7f7".padEnd(40, "0");
const read = (given: unknown, env = {}) =>
  JSON.parse(
    JSON.stringify(readRelease({ VERSION_JSON: JSON.stringify(given), ...env }))
  );

it("reads what a release wrote", () => {
  const release = {
    environment: "production",
    version: "2026.12.25.2",
    tag: "v1.2.3",
    branch: "custom",
    commit,
    commit_short: "a5eb7f7",
    deployed_at: "2026-12-25T23:10:00+01:00",
  };

  // Who released is not for a page anybody can open
  expect(read({ ...release, released_by: "someone" })).toEqual(release);
});

it("has no version without a commit", () => {
  expect(readRelease({})).toEqual({ environment: undefined });
  expect(readRelease({ VERSION_JSON: "" })).toEqual({ environment: undefined });
  expect(readRelease({ VERSION_JSON: "{" })).toEqual({
    environment: undefined,
  });
  expect(readRelease({ VERSION_JSON: "null" })).toEqual({
    environment: undefined,
  });
  expect(read({ environment: "test", version: "2026.12.25.2" })).toEqual({
    environment: "test",
  });
});

it("leaves out what does not read as it should", () => {
  expect(
    read({
      commit,
      environment: 7,
      version: "latest",
      tag: null,
      branch: "",
      deployed_at: "yesterday",
      dirty: "no",
    })
  ).toEqual({ commit, commit_short: "a5eb7f7" });
  expect(read({ commit, deployed_at: "2026-99-99T00:00:00Z" })).toEqual({
    commit,
    commit_short: "a5eb7f7",
  });
});

it("spells out the main environments and keeps other names", () => {
  expect(read({ environment: "prod" }).environment).toBe("production");
  expect(read({ environment: "dev" }).environment).toBe("development");
  expect(read({ environment: "test2" }).environment).toBe("test2");
});

it("always calls the prototype one", () => {
  expect(readRelease({ PROTOTYPE: "true" })).toEqual({
    environment: "prototype",
  });
  expect(
    read({ environment: "production", commit }, { PROTOTYPE: "true" })
  ).toMatchObject({ environment: "prototype", commit });
});
