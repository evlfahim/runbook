import { describe, it, expect } from "vitest";
import { App } from "./App";

describe("web-ui", () => {
  it("exports App component", () => {
    expect(typeof App).toBe("function");
  });
});
