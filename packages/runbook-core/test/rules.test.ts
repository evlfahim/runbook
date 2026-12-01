import { describe, it, expect } from "vitest";
import { evaluateRules, sortBySeverity, defaultRules } from "../src/index";
import type { GitCommitEvent, IssueEvent, LogEvent } from "../src/index";

const commit = (over: Partial<GitCommitEvent> = {}): GitCommitEvent => ({
  id: "abc123", source: "git", kind: "commit", hash: "abc123", author: "alice",
  timestamp: "2026-12-01T00:00:00.000Z", message: "deploy: ship v1.2", files: [], ref: "abc123", ...over,
});
const issue = (over: Partial<IssueEvent> = {}): IssueEvent => ({
  id: "42", source: "issue", kind: "issue", title: "Login broken", status: "open",
  labels: [], assignee: "bob", ...over,
});
const log = (over: Partial<LogEvent> = {}): LogEvent => ({
  id: "app.log:1", source: "log", kind: "log", message: "ERROR boom", severity: "error", line: 1, ...over,
});

describe("rule engine", () => {
  it("maps error log lines to error checklist items", () => {
    const items = evaluateRules([log()]);
    expect(items).toHaveLength(1);
    expect(items[0].severity).toBe("error");
    expect(items[0].ruleId).toBe("log-error");
    expect(items[0].evidence).toEqual(["app.log:1"]);
  });

  it("maps deploy commits to owner-assigned info items", () => {
    const items = evaluateRules([commit()]);
    const deploy = items.find((i) => i.ruleId === "deploy-commit");
    expect(deploy).toBeDefined();
    expect(deploy!.owner).toBe("alice");
    expect(deploy!.severity).toBe("info");
  });

  it("maps error commits to error items", () => {
    const items = evaluateRules([commit({ message: "fix: failure in payment flow" })]);
    const err = items.find((i) => i.ruleId === "error-commit");
    expect(err).toBeDefined();
    expect(err!.severity).toBe("error");
  });

  it("maps open issues to items with assignee and severity from labels", () => {
    const items = evaluateRules([issue({ labels: ["p1"] })]);
    const it = items.find((i) => i.ruleId === "open-issue");
    expect(it).toBeDefined();
    expect(it!.owner).toBe("bob");
    expect(it!.severity).toBe("error");
  });

  it("ignores closed issues and info logs", () => {
    const items = evaluateRules([issue({ status: "closed" }), log({ severity: "info", message: "ok" })]);
    expect(items).toHaveLength(0);
  });

  it("sorts by severity descending", () => {
    const items = evaluateRules([log(), commit(), issue({ labels: ["p0"] })]);
    const sorted = sortBySeverity(items);
    const ranks = sorted.map((i) => (i.severity === "error" ? 3 : i.severity === "warning" ? 2 : 1));
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
  });

  it("exposes default rules", () => {
    expect(defaultRules.length).toBeGreaterThanOrEqual(5);
  });
});
