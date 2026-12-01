import { describe, it, expect } from "vitest";
import { collectEvents, buildRunbook, renderChecklistHtml } from "./src/lib";

describe("obsidian-plugin lib", () => {
  it("collects events from log/json files", () => {
    const events = collectEvents([
      { path: "a.log", content: "2026-12-01T10:00:00Z ERROR boom\n" },
      { path: "issues.json", content: JSON.stringify([{ id: "1", title: "t", status: "open", assignee: "alice" }]) },
    ]);
    expect(events.length).toBe(2);
  });

  it("builds a runbook with markdown", () => {
    const { checklist, markdown } = buildRunbook([
      { path: "a.log", content: "2026-12-01T10:00:00Z ERROR boom\n" },
    ]);
    expect(checklist.stats.total).toBeGreaterThan(0);
    expect(markdown).toContain("#");
  });

  it("renders checklist HTML with escaping", () => {
    const { checklist } = buildRunbook([{ path: "a.log", content: "2026-12-01T10:00:00Z ERROR <b>boom</b>\n" }]);
    const html = renderChecklistHtml(checklist);
    expect(html).toContain("evidence-runbook-list");
    expect(html).not.toContain("<b>boom</b>");
  });
});
