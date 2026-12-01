import { describe, it, expect } from "vitest";
import { CORE_VERSION } from "../src/index";

describe("runbook-core", () => {
  it("exposes version", () => {
    expect(CORE_VERSION).toBe("0.1.0");
  });
});
