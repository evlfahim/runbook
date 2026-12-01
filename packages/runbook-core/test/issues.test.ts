import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseIssues, scanIssuesFile } from "../src/scanners/issues";

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "runbook-issues-"));
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("parseIssues", () => {
  it("parses a JSON array of issues", () => {
    const raw = JSON.stringify([
      { id: "1", title: "Bug", status: "open", assignee: "Alice", labels: ["bug", "p1"], created_at: "2026-11-01T10:00:00Z" },
      { id: "2", title: "Feature", status: "closed", assignee: "Bob", labels: "enhancement" },
    ]);
    const events = parseIssues(raw);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ id: "1", title: "Bug", status: "open", assignee: "Alice", labels: ["bug", "p1"] });
    expect(events[0].timestamp).toBe("2026-11-01T10:00:00.000Z");
    expect(events[1].status).toBe("closed");
    expect(events[1].labels).toEqual(["enhancement"]);
  });

  it("parses a JSON object wrapping an issues array", () => {
    const raw = JSON.stringify({ issues: [{ id: "9", title: "X", state: "open" }] });
    const events = parseIssues(raw);
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe("9");
    expect(events[0].status).toBe("open");
  });

  it("parses CSV exports with quoted cells", () => {
    const raw = 'id,title,status,assignee,labels,created_at\n1,"Fix, the bug",open,Alice,"bug;p1",2026-11-01T10:00:00Z\n2,Other,closed,Bob,enhancement,';
    const events = parseIssues(raw, "csv");
    expect(events).toHaveLength(2);
    expect(events[0].title).toBe("Fix, the bug");
    expect(events[0].labels).toEqual(["bug", "p1"]);
    expect(events[1].status).toBe("closed");
  });

  it("returns [] for empty input", () => {
    expect(parseIssues("")).toEqual([]);
    expect(parseIssues("   ")).toEqual([]);
  });
});

describe("scanIssuesFile", () => {
  it("reads JSON and CSV files from disk", () => {
    const jsonPath = join(dir, "issues.json");
    writeFileSync(jsonPath, JSON.stringify([{ id: "1", title: "A", status: "open" }]));
    expect(scanIssuesFile(jsonPath)).toHaveLength(1);

    const csvPath = join(dir, "issues.csv");
    writeFileSync(csvPath, "id,title,status\n1,A,open\n");
    expect(scanIssuesFile(csvPath)).toHaveLength(1);
  });
});
