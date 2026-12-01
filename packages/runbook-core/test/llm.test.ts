import { describe, it, expect } from "vitest";
import { enrichSummary, buildPrompt, fallbackSummary } from "../src/llm/enrich.js";

const checklist = {
  stats: { total: 2, errors: 1, warnings: 1, info: 0, open: 2 },
  items: [
    { title: "Error in deploy", severity: "error", owner: "alice", action: "Check logs", evidence: ["git:abc"] },
    { title: "Warning in queue", severity: "warning", owner: "bob", action: "Check queue", evidence: ["log:x"] },
  ],
};

describe("llm enrichment", () => {
  it("returns fallback when disabled", async () => {
    const r = await enrichSummary(checklist, { enabled: false });
    expect(r.source).toBe("disabled");
    expect(r.summary).toContain("2 checklist items");
  });
  it("uses ollama response when available", async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ response: "Summary from LLM." }), { status: 200 });
    const r = await enrichSummary(checklist, { enabled: true, fetchImpl: fetchImpl as typeof fetch });
    expect(r.source).toBe("ollama");
    expect(r.summary).toBe("Summary from LLM.");
  });
  it("falls back on error", async () => {
    const fetchImpl = async () => { throw new Error("conn refused"); };
    const r = await enrichSummary(checklist, { enabled: true, fetchImpl: fetchImpl as typeof fetch });
    expect(r.source).toBe("fallback");
    expect(r.error).toContain("conn refused");
    expect(r.summary).toContain("Top errors");
  });
  it("buildPrompt includes stats and items", () => {
    const p = buildPrompt(checklist);
    expect(p).toContain("2 items");
    expect(p).toContain("Error in deploy");
  });
  it("fallbackSummary lists owners", () => {
    expect(fallbackSummary(checklist)).toContain("alice");
  });
});
