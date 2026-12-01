import { describe, it, expect } from "vitest";
import { generateChecklist, exportMarkdown, exportJSON, exportHTML, buildSession } from "../src/index";
import type { EvidenceEvent } from "../src/index";

const events: EvidenceEvent[] = [
  { id: "c1", source: "git", kind: "commit", message: "deploy v1.2", author: "alice", ref: "abc123" },
  { id: "l1", source: "log", kind: "log", message: "ERROR boom", severity: "error" },
];

const checklist = generateChecklist(events);

describe("exporters", () => {
  it("buildSession includes stats, skipped files and notes", () => {
    const s = buildSession(checklist, { title: "T", generatedAt: "2026-12-01T00:00:00Z", skippedFiles: ["a.log"], notes: "n" });
    expect(s.title).toBe("T");
    expect(s.skippedFiles).toEqual(["a.log"]);
    expect(s.notes).toBe("n");
    expect(s.stats.total).toBe(checklist.stats.total);
  });

  it("exportMarkdown emits frontmatter and checklist", () => {
    const md = exportMarkdown(checklist, { title: "T", generatedAt: "2026-12-01T00:00:00Z" });
    expect(md).toContain("---\ntitle: \"T\"");
    expect(md).toContain("# T");
    expect(md).toContain("## Checklist");
    expect(md).toContain("- [ ]");
    expect(md).toContain("## Evidence");
  });

  it("exportJSON round-trips session", () => {
    const parsed = JSON.parse(exportJSON(checklist, { title: "T" }));
    expect(parsed.title).toBe("T");
    expect(parsed.items.length).toBe(checklist.items.length);
    expect(parsed.stats.total).toBe(checklist.stats.total);
  });

  it("exportHTML emits a styled brief with escaped content", () => {
    const md = exportHTML(checklist, { title: "A <b> & \"Q\"" });
    expect(md).toContain("<!doctype html>");
    expect(md).toContain("A &lt;b&gt; &amp; &quot;Q&quot;");
    expect(md).toContain("<table>");
    expect(md).toContain("sev-error");
  });
});
