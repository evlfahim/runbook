import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseLog, scanLogFile } from "../src/scanners/logs";

let dir: string;

beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "runbook-logs-")); });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("parseLog", () => {
  it("parses lines with timestamps and severity", () => {
    const raw = [
      "2026-11-01T10:00:00Z INFO service started",
      "2026-11-01 10:00:01 WARN slow query",
      "2026-11-01T10:00:02Z ERROR unhandled exception",
      "",
      "plain line without timestamp",
    ].join("\n");
    const events = parseLog(raw, "app.log");
    expect(events).toHaveLength(4);
    expect(events[0]).toMatchObject({ severity: "info", line: 1, timestamp: "2026-11-01T10:00:00.000Z" });
    expect(events[1].severity).toBe("warning");
    expect(events[2].severity).toBe("error");
    expect(events[3].timestamp).toBeUndefined();
    expect(events[3].id).toBe("app.log:5");
  });

  it("returns [] for empty input", () => {
    expect(parseLog("")).toEqual([]);
  });
});

describe("scanLogFile", () => {
  it("reads a log file from disk", () => {
    const p = join(dir, "app.log");
    writeFileSync(p, "2026-11-01T10:00:00Z ERROR boom\n");
    const events = scanLogFile(p);
    expect(events).toHaveLength(1);
    expect(events[0].severity).toBe("error");
    expect(events[0].id).toBe("app.log:1");
  });
});
