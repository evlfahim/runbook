import { describe, it, expect } from "vitest";
import { generateChecklist } from "../src/index";
import type { EvidenceEvent } from "../src/index";

const events: EvidenceEvent[] = [
  { id: "c1", source: "git", kind: "commit", message: "deploy v1.2", author: "alice", ref: "abc123" },
  { id: "c2", source: "git", kind: "commit", message: "fix error in parser", author: "bob", ref: "def456" },
  { id: "l1", source: "log", kind: "log", message: "ERROR boom", severity: "error" },
  { id: "i1", source: "issue", kind: "issue", message: "t", ref: "42", author: "carol" } as EvidenceEvent,
];

describe("generateChecklist", () => {
  it("produces items with owners and evidence links", () => {
    const r = generateChecklist(events);
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.stats.total).toBe(r.items.length);
    for (const it of r.items) {
      expect(it.id).toBeTruthy();
      expect(it.evidence.length).toBeGreaterThan(0);
      expect(it.status).toBe("open");
    }
    const deploy = r.items.find((i) => i.ruleId === "deploy-commit");
    expect(deploy?.owner).toBe("alice");
    expect(r.links.some((l) => l.ref === "abc123" && l.source === "git")).toBe(true);
  });

  it("dedupes identical items and merges evidence", () => {
    const dup: EvidenceEvent[] = [
      { id: "l1", source: "log", kind: "log", message: "ERROR boom", severity: "error" },
      { id: "l2", source: "log", kind: "log", message: "ERROR boom", severity: "error" },
    ];
    const r = generateChecklist(dup);
    const errs = r.items.filter((i) => i.ruleId === "log-error");
    expect(errs.length).toBe(1);
    expect(errs[0].evidence.length).toBe(2);
  });

  it("applies owner overrides", () => {
    const r = generateChecklist(events, { ownerOverrides: { abc123: "dave" } });
    const deploy = r.items.find((i) => i.ruleId === "deploy-commit");
    expect(deploy?.owner).toBe("dave");
  });

  it("sorts errors before warnings", () => {
    const r = generateChecklist(events);
    const sev = r.items.map((i) => i.severity);
    const rank = { error: 3, warning: 2, info: 1 } as const;
    for (let i = 1; i < sev.length; i++) expect(rank[sev[i - 1]]).toBeGreaterThanOrEqual(rank[sev[i]]);
  });
});
