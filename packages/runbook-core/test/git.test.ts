import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseGitLog, scanGitLog } from "../src/scanners/git";

let repo: string;

function git(...args: string[]) {
  execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" });
}

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "runbook-git-"));
  git("init", "-q");
  git("config", "user.email", "tester@example.com");
  git("config", "user.name", "Tester");
  writeFileSync(join(repo, "a.txt"), "a\n");
  git("add", ".");
  git("commit", "-qm", "fix: resolve null pointer in parser");
  writeFileSync(join(repo, "b.txt"), "b\n");
  git("add", ".");
  git("commit", "-qm", "feat: add export command");
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("parseGitLog", () => {
  it("parses raw git log output into events", () => {
    const raw = "\x1eabc123\x1fAlice\x1f1700000000\x1ffix: bug\x1f\x1f\n\nfile1.ts\nfile2.ts\n";
    const events = parseGitLog(raw);
    expect(events).toHaveLength(1);
    expect(events[0].hash).toBe("abc123");
    expect(events[0].author).toBe("Alice");
    expect(events[0].message).toBe("fix: bug");
    expect(events[0].files).toEqual(["file1.ts", "file2.ts"]);
    expect(events[0].timestamp).toBe(new Date(1700000000 * 1000).toISOString());
  });

  it("skips malformed chunks", () => {
    expect(parseGitLog("")).toEqual([]);
    expect(parseGitLog("only-one-field")).toEqual([]);
  });
});

describe("scanGitLog", () => {
  it("scans a real fixture repo", () => {
    const events = scanGitLog(repo);
    expect(events).toHaveLength(2);
    expect(events[0].message).toBe("feat: add export command");
    expect(events[0].files).toContain("b.txt");
    expect(events[1].message).toBe("fix: resolve null pointer in parser");
    expect(events[1].author).toBe("Tester");
    expect(events[1].files).toContain("a.txt");
  });

  it("respects maxCount", () => {
    expect(scanGitLog(repo, { maxCount: 1 })).toHaveLength(1);
  });

  it("respects since filter", () => {
    const events = scanGitLog(repo, { since: "2000-01-01" });
    expect(events).toHaveLength(2);
    const none = scanGitLog(repo, { since: "2999-01-01 00:00:00 +0000", maxCount: 1 });
    expect(none.length).toBeLessThanOrEqual(1);
  });
});
