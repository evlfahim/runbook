export interface EnrichOptions {
  enabled?: boolean;
  endpoint?: string; // default http://127.0.0.1:11434
  model?: string;    // default "llama3.2"
  timeoutMs?: number; // default 15000
  fetchImpl?: typeof fetch;
}

export interface EnrichResult {
  summary: string;
  source: "ollama" | "fallback" | "disabled";
  error?: string;
}

interface ChecklistLike {
  stats: { total: number; errors: number; warnings: number; info: number; open: number };
  items: Array<{ title: string; severity: string; owner?: string; action: string; evidence: string[] }>;
}

export function buildPrompt(checklist: ChecklistLike): string {
  const lines = checklist.items.slice(0, 20).map((it) =>
    `- [${it.severity}] ${it.title} (owner: ${it.owner ?? "unassigned"}) — ${it.action} (evidence: ${it.evidence.join(", ")})`
  );
  return [
    "You are an incident runbook assistant. Summarize the incident brief in 3-5 sentences.",
    `Stats: ${checklist.stats.total} items (${checklist.stats.errors} errors, ${checklist.stats.warnings} warnings, ${checklist.stats.info} info, ${checklist.stats.open} open).`,
    "Checklist items:",
    ...lines,
    "Reply with the summary only.",
  ].join("\n");
}

export function fallbackSummary(checklist: ChecklistLike): string {
  const s = checklist.stats;
  const top = checklist.items.filter((i) => i.severity === "error").slice(0, 3).map((i) => i.title);
  const parts = [
    `Incident brief: ${s.total} checklist items — ${s.errors} errors, ${s.warnings} warnings, ${s.info} info (${s.open} open).`,
  ];
  if (top.length) parts.push(`Top errors: ${top.join("; ")}.`);
  const owners = [...new Set(checklist.items.map((i) => i.owner).filter(Boolean))];
  if (owners.length) parts.push(`Owners involved: ${owners.join(", ")}.`);
  return parts.join(" ");
}

export async function enrichSummary(checklist: ChecklistLike, opts: EnrichOptions = {}): Promise<EnrichResult> {
  if (opts.enabled !== true) return { summary: fallbackSummary(checklist), source: "disabled" };
  const endpoint = (opts.endpoint ?? "http://127.0.0.1:11434").replace(/\/$/, "");
  const model = opts.model ?? "llama3.2";
  const timeoutMs = opts.timeoutMs ?? 15000;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const prompt = buildPrompt(checklist);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetchImpl(`${endpoint}/api/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, prompt, stream: false }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`Ollama responded ${res.status}`);
    const data = (await res.json()) as { response?: string };
    const text = (data.response ?? "").trim();
    if (!text) throw new Error("Empty response from Ollama");
    return { summary: text, source: "ollama" };
  } catch (err) {
    return { summary: fallbackSummary(checklist), source: "fallback", error: err instanceof Error ? err.message : String(err) };
  }
}
