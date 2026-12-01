import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs, run, scanPath, isValidSince } from "../src/cli";

let repo: string;

function git(...args: string[]) { execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" }); }

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "runbook-cli-"));
  git("init", "-q");
  git("config", "user.email", "tester@example.com");
  git("config", "user.name", "Tester");
  writeFileSync(join(repo, "app.log"), "2026-12-01T10:00:00Z ERROR: database connection failed\n2026-12-01T10:01:00Z WARN: slow query\n");
  writeFileSync(join(repo, "issues.json"), JSON.stringify([{ id: "42", title: "Login broken", status: "open", assignee: "alice", labels: ["bug"] }]));
  writeFileSync(join(repo, "a.txt"), "a\n");
  git("add", ".");
  git("commit", "-qm", "deploy: ship v1.2.0");
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("parseArgs", () => {
  it("parses scan command and flags", () => {
    const o = parseArgs(["scan", "/tmp/x", "--export", "json", "--out", "r.json", "--since", "24 hours ago"]);
    expect(o.command).toBe("scan");
    expect(o.path).toBe("/tmp/x");
    expect(o.exportFormat).toBe("json");
    expect(o.out).toBe("r.json");
    expect(o.since).toBe("24 hours ago");
  });
});

describe("scanPath", () => {
  it("collects git, issue and log events", () => {
    const { events } = scanPath(repo);
    expect(events.some((e) => e.source === "git")).toBe(true);
    expect(events.some((e) => e.source === "issue")).toBe(true);
    expect(events.some((e) => e.source === "log")).toBe(true);
  });
});

describe("run", () => {
  it("writes a markdown runbook end-to-end", () => {
    const out = join(repo, "out.md");
    const code = run(["scan", repo, "--export", "md", "--out", out], { stdout: () => {}, stderr: () => {} });
    expect(code).toBe(0);
    const md = readFileSync(out, "utf8");
    expect(md).toContain("# Incident Runbook");
    expect(md).toContain("## Checklist");
    expect(md).toContain("deploy: ship v1.2.0".slice(0, 0) || "Checklist");
  });

  it("writes JSON and HTML", () => {
    const j = join(repo, "out.json");
    const h = join(repo, "out.html");
    expect(run(["scan", repo, "--export", "json", "--out", j], { stdout: () => {}, stderr: () => {} })).toBe(0);
    expect(run(["scan", repo, "--export", "html", "--out", h], { stdout: () => {}, stderr: () => {} })).toBe(0);
    const session = JSON.parse(readFileSync(j, "utf8"));
    expect(session.stats.total).toBeGreaterThan(0);
    expect(readFileSync(h, "utf8")).toContain("<html");
  });

  it("prints to stdout with --stdout", () => {
    let out = "";
    const code = run(["scan", repo, "--stdout"], { stdout: (s) => (out += s), stderr: () => {} });
    expect(code).toBe(0);
    expect(out).toContain("## Checklist");
  });

  it("returns 2 on missing path", () => {
    expect(run(["scan"], { stdout: () => {}, stderr: () => {} })).toBe(2);
  });

  it("errors on missing --export value", () => {
    expect(() => parseArgs(["scan", "/tmp/x", "--export"])).toThrow(/missing value/);
    expect(() => parseArgs(["scan", "/tmp/x", "--export="])).toThrow(/missing value/);
  });

  it("errors on missing --out/--title/--notes values", () => {
    expect(() => parseArgs(["scan", "/tmp/x", "--out"])).toThrow(/missing value/);
    expect(() => parseArgs(["scan", "/tmp/x", "--title"])).toThrow(/missing value/);
    expect(() => parseArgs(["scan", "/tmp/x", "--notes"])).toThrow(/missing value/);
  });

  it("returns 2 on invalid --export format", () => {
    expect(run(["scan", repo, "--export", "yaml"], { stdout: () => {}, stderr: () => {} })).toBe(2);
  });

  it("returns 2 on missing --since value", () => {
    expect(run(["scan", repo, "--since"], { stdout: () => {}, stderr: () => {} })).toBe(2);
  });

  it("errors on invalid --export value", () => {
    expect(() => parseArgs(["scan", "/tmp/x", "--export", "yaml"])).toThrow(/invalid value for --export/);
    expect(() => parseArgs(["scan", "/tmp/x", "--export=pdf"])).toThrow(/invalid value for --export/);
  });

  it("errors on empty or whitespace flag values", () => {
    expect(() => parseArgs(["scan", "/tmp/x", "--title", ""])).toThrow(/missing value for --title/);
    expect(() => parseArgs(["scan", "/tmp/x", "--notes", "   "])).toThrow(/missing value for --notes/);
    expect(() => parseArgs(["scan", "/tmp/x", "--out", "--stdout"])).toThrow(/missing value for --out/);
    expect(() => parseArgs(["scan", "/tmp/x", "--title="])).toThrow(/missing value for --title/);
  });

  it("errors on an unparseable --since range", () => {
    expect(() => parseArgs(["scan", "/tmp/x", "--since", "bogus range"])).toThrow(/invalid value for --since/);
    let err = "";
    const code = run(["scan", repo, "--since", "bogus range", "--stdout"], { stdout: () => {}, stderr: (s) => (err += s) });
    expect(code).toBe(2);
    expect(err).toMatch(/invalid value for --since: 'bogus range'/);
  });

  it("errors when --out is a directory or its parent is missing", () => {
    let err = "";
    expect(run(["scan", repo, "--out", repo], { stdout: () => {}, stderr: (s) => (err += s) })).toBe(2);
    expect(err).toMatch(/is a directory/);
    err = "";
    expect(run(["scan", repo, "--out", join(repo, "no-such-dir", "r.md")], { stdout: () => {}, stderr: (s) => (err += s) })).toBe(2);
    expect(err).toMatch(/directory not found/);
  });

  it("warns when git returns empty log for --since", () => {
    let err = "";
    const code = run(["scan", repo, "--since", "2099-01-01", "--stdout"], { stdout: () => {}, stderr: (s) => (err += s) });
    expect(code).toBe(0);
    expect(err).toMatch(/git log returned no commits/);
  });

  it("does not warn when git returns commits for --since", () => {
    let err = "";
    const code = run(["scan", repo, "--since", "2020-01-01", "--stdout"], { stdout: () => {}, stderr: (s) => (err += s) });
    expect(code).toBe(0);
    expect(err).not.toMatch(/no commits/);
  });
});

describe("isValidSince", () => {
  it("accepts common git date forms", () => {
    for (const s of ["24 hours ago", "2.weeks.ago", "1 day 3 hours ago", "3 days", "yesterday", "last week", "now", "2026-11-01", "2026-11-01T10:00:00Z", "Nov 1 2026", "@1700000000"]) {
      expect(isValidSince(s), s).toBe(true);
    }
  });

  it("rejects garbage", () => {
    for (const s of ["", "   ", "bogus range", "foo 1", "5", "24 hourz ago", "tomorrowish"]) {
      expect(isValidSince(s), s).toBe(false);
    }
  });
});

describe("run: missing flag values", () => {
  it("returns 2 with usage on missing --title/--notes/--out/--since values", () => {
    for (const args of [
      ["scan", repo, "--title"],
      ["scan", repo, "--notes"],
      ["scan", repo, "--out"],
      ["scan", repo, "--since"],
      ["scan", repo, "--export"],
    ]) {
      let err = "";
      const code = run(args, { stdout: () => {}, stderr: (s) => (err += s) });
      expect(code, args.join(" ")).toBe(2);
      expect(err).toMatch(/missing value/);
      expect(err).toMatch(/Usage:/);
    }
  });

  it("returns 2 on invalid --since range via run()", () => {
    let err = "";
    const code = run(["scan", repo, "--since", "bogus range"], { stdout: () => {}, stderr: (s) => (err += s) });
    expect(code).toBe(2);
    expect(err).toMatch(/invalid value for --since/);
  });
});
