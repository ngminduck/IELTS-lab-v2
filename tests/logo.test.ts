import { describe, expect, it } from "vitest";
import { logoLabMarkClass } from "@/components/logo";

describe("Logo", () => {
  it("applies inverted styling to the room wordmark", () => {
    const inverted = logoLabMarkClass(true, false);
    expect(inverted).toContain("labMarkInverted");
    expect(inverted).not.toBe(logoLabMarkClass(false, false));
  });
});
