import { describe, it, expect } from "vitest";
import { App } from "./main";

describe("web-ui", () => {
  it("renders placeholder", () => {
    expect(App()).toBe("runbook web ui");
  });
});
