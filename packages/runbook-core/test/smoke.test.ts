import { describe, it, expect } from "vitest";
import { CORE_VERSION, placeholder } from "../src/index";

describe("runbook-core", () => {
  it("exposes version and placeholder", () => {
    expect(CORE_VERSION).toBe("0.1.0");
    expect(placeholder()).toBe("runbook-core");
  });
});
