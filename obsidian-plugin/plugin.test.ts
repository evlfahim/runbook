import { describe, it, expect } from "vitest";
import { pluginName } from "./main";

describe("obsidian-plugin", () => {
  it("exposes plugin name", () => {
    expect(pluginName()).toBe("evidence-runbook");
  });
});
