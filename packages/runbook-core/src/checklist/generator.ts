import type { EvidenceEvent } from "../index.js";
import { evaluateRules, sortBySeverity } from "../rules/engine.js";
import type { ChecklistItem, Rule } from "../rules/engine.js";

export interface EvidenceLink {
  ref: string;
  source: "git" | "issue" | "log" | "unknown";
  label: string;
  url: string;
}

export interface GeneratedChecklist {
  items: ChecklistItem[];
  links: EvidenceLink[];
  stats: { total: number; errors: number; warnings: number; info: number; open: number };
}

export interface GenerateOptions {
  rules?: Rule[];
  ownerOverrides?: Record<string, string>; // evidence ref -> owner
  dedupe?: boolean;
}

function linkFor(ref: string, events: EvidenceEvent[]): EvidenceLink {
  const ev = events.find((e) => e.id === ref || e.ref === ref);
  const source = ev?.source ?? "unknown";
  if (source === "git") return { ref, source, label: `commit ${ref.slice(0, 7)}`, url: `git:${ref}` };
  if (source === "issue") return { ref, source, label: `issue ${ref}`, url: `issue:${ref}` };
  if (source === "log") return { ref, source, label: `log ${ref}`, url: `log:${ref}` };
  return { ref, source, label: ref, url: ref };
}

function ownerFor(item: ChecklistItem, events: EvidenceEvent[], overrides: Record<string, string>): string | undefined {
  for (const ref of item.evidence) {
    if (overrides[ref]) return overrides[ref];
  }
  if (item.owner) return item.owner;
  for (const ref of item.evidence) {
    const ev = events.find((e) => e.id === ref || e.ref === ref);
    if (!ev) continue;
    if (ev.source === "git" && ev.author) return ev.author;
    if (ev.source === "issue") {
      const assignee = (ev as unknown as { assignee?: string }).assignee;
      if (assignee) return assignee;
    }
  }
  return undefined;
}

/** Dedupe items with identical title+action+owner, merging evidence refs. */
function dedupeItems(items: ChecklistItem[]): ChecklistItem[] {
  const map = new Map<string, ChecklistItem>();
  for (const it of items) {
    const key = `${it.ruleId}|${it.title}|${it.action}|${it.owner ?? ""}`;
    const existing = map.get(key);
    if (existing) {
      for (const ref of it.evidence) if (!existing.evidence.includes(ref)) existing.evidence.push(ref);
    } else {
      map.set(key, { ...it, evidence: [...it.evidence] });
    }
  }
  return [...map.values()];
}

/** Build a deduplicated, owner-assigned, evidence-linked checklist from evidence events. */
export function generateChecklist(events: EvidenceEvent[], options: GenerateOptions = {}): GeneratedChecklist {
  const { rules, ownerOverrides = {}, dedupe = true } = options;
  let items = evaluateRules(events, rules);
  items = items.map((it, i) => ({ ...it, id: `item-${i + 1}`, owner: ownerFor(it, events, ownerOverrides) }));
  if (dedupe) items = dedupeItems(items).map((it, i) => ({ ...it, id: `item-${i + 1}` }));
  items = sortBySeverity(items);

  const refs = new Set<string>();
  for (const it of items) for (const ref of it.evidence) refs.add(ref);
  const links = [...refs].map((r) => linkFor(r, events));

  const stats = {
    total: items.length,
    errors: items.filter((i) => i.severity === "error").length,
    warnings: items.filter((i) => i.severity === "warning").length,
    info: items.filter((i) => i.severity === "info").length,
    open: items.filter((i) => i.status === "open").length,
  };
  return { items, links, stats };
}
