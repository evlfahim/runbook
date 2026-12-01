import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn } from "node:child_process";

const PORT = 18787;
let proc;

beforeAll(async () => {
  proc = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
});
afterAll(() => proc?.kill());

describe("/api/scan 400 errors", () => {
  it("echoes the path for a missing path", async () => {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/scan?path=/nonexistent-xyz-123`);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("/nonexistent-xyz-123");
  });
  it("echoes the path for a file path", async () => {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/scan?path=package.json`);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("package.json");
  });
  it("returns 400 when path param is missing", async () => {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/scan`);
    expect(res.status).toBe(400);
  });
});
