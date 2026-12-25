import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps a color beside a title size", () => {
    expect(cn("text-title", "text-primary")).toBe("text-title text-primary");
  });

  it("lets a later size replace a title size", () => {
    expect(cn("text-title", "text-sm")).toBe("text-sm");
    expect(cn("text-sm", "text-heading")).toBe("text-heading");
  });
});
