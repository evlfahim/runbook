import React, { useState, useMemo } from "react";

type Severity = "info" | "warning" | "error";
type Status = "open" | "done" | "skipped";

interface ChecklistItem {
  id: string;
  title: string;
  action: string;
  severity: Severity;
  owner?: string;
  evidence: string[];
  status: Status;
  ruleId: string;
}
interface EvidenceLink { ref: string; source: string; label: string; url: string; }
interface Stats { total: number; errors: number; warnings: number; info: number; open: number; }
interface Checklist { items: ChecklistItem[]; links: EvidenceLink[]; stats: Stats; }
interface ScanResult { events: any[]; checklist: Checklist; skippedFiles: string[]; source: string; path?: string; }

const API = "/api";

export function App() {
  const [path, setPath] = useState("");
  const [since, setSince] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [links, setLinks] = useState<EvidenceLink[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"checklist" | "evidence">("checklist");
  const [notes, setNotes] = useState("");
  const [title, setTitle] = useState("Incident Runbook");

  const stats = useMemo(() => {
    const s = { total: items.length, errors: 0, warnings: 0, info: 0, open: 0 };
    for (const it of items) {
      if (it.severity === "error") s.errors++;
      else if (it.severity === "warning") s.warnings++;
      else s.info++;
      if (it.status === "open") s.open++;
    }
    return s;
  }, [items]);

  async function scanPath() {
    if (!path.trim()) return;
    setLoading(true); setError("");
    try {
      const q = new URLSearchParams({ path: path.trim() });
      if (since.trim()) q.set("since", since.trim());
      const r = await fetch(`${API}/scan?${q}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "scan failed");
      applyResult(data);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setLoading(true); setError("");
    try {
      const payload = [];
      for (const f of Array.from(files)) {
        payload.push({ name: f.name, content: await f.text() });
      }
      const r = await fetch(`${API}/scan-files`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ files: payload }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "scan failed");
      applyResult(data);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  function applyResult(data: ScanResult) {
    setResult(data);
    setItems(data.checklist.items);
    setLinks(data.checklist.links);
    setSkipped(data.skippedFiles ?? []);
    setEvents(data.events ?? []);
  }

  function updateItem(id: string, patch: Partial<ChecklistItem>) {
    setItems((prev) => prev.map((it) => it.id === id ? { ...it, ...patch } : it));
  }

  async function exportFile(format: "md" | "json" | "html") {
    const checklist: Checklist = { items, links, stats };
    const meta = { title, notes, skippedFiles: skipped };
    const r = await fetch(`${API}/export`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ checklist, meta, format }) });
    const text = await r.text();
    const blob = new Blob([text], { type: format === "html" ? "text/html" : format === "json" ? "application/json" : "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `runbook.${format}`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app">
      <header>
        <h1>Evidence Runbook</h1>
        <p className="tagline">Local-first incident runbook generator</p>
      </header>

      <section className="panel">
        <h2>Scan</h2>
        <div className="row">
          <input className="grow" placeholder="Path to repo / folder (e.g. .)" value={path} onChange={(e) => setPath(e.target.value)} onKeyDown={(e) => e.key === "Enter" && scanPath()} />
          <input className="since" placeholder="since (e.g. 24 hours ago)" value={since} onChange={(e) => setSince(e.target.value)} />
          <button onClick={scanPath} disabled={loading}>{loading ? "Scanning…" : "Scan path"}</button>
        </div>
        <div className="row">
          <label className="file-btn">
            Upload files (.json/.csv/.log/.txt)
            <input type="file" multiple accept=".json,.csv,.log,.txt" onChange={(e) => uploadFiles(e.target.files)} hidden />
          </label>
          <span className="hint">or pick files directly — no server path needed</span>
        </div>
        {error && <div className="error">{error}</div>}
        {result && <div className="meta">Source: {result.source}{result.path ? ` · ${result.path}` : ""} · {events.length} events · {skipped.length} skipped</div>}
      </section>

      {items.length > 0 && (
        <>
          <section className="panel stats">
            <div className="stat"><b>{stats.total}</b><span>items</span></div>
            <div className="stat err"><b>{stats.errors}</b><span>errors</span></div>
            <div className="stat warn"><b>{stats.warnings}</b><span>warnings</span></div>
            <div className="stat info"><b>{stats.info}</b><span>info</span></div>
            <div className="stat open"><b>{stats.open}</b><span>open</span></div>
          </section>

          <section className="panel">
            <div className="tabs">
              <button className={tab === "checklist" ? "active" : ""} onClick={() => setTab("checklist")}>Checklist ({items.length})</button>
              <button className={tab === "evidence" ? "active" : ""} onClick={() => setTab("evidence")}>Evidence ({events.length})</button>
            </div>

            {tab === "checklist" ? (
              <ul className="items">
                {items.map((it) => (
                  <li key={it.id} className={`item sev-${it.severity} ${it.status === "done" ? "done" : ""}`}>
                    <div className="item-head">
                      <input type="checkbox" checked={it.status === "done"} onChange={() => updateItem(it.id, { status: it.status === "done" ? "open" : "done" })} />
                      <span className={`sev sev-${it.severity}`}>{it.severity}</span>
                      <div className="item-title">{it.title}</div>
                    </div>
                    <div className="item-action">{it.action}</div>
                    <div className="item-foot">
                      <input className="owner" placeholder="owner" value={it.owner ?? ""} onChange={(e) => updateItem(it.id, { owner: e.target.value || undefined })} />
                      <select value={it.status} onChange={(e) => updateItem(it.id, { status: e.target.value as Status })}>
                        <option value="open">open</option>
                        <option value="done">done</option>
                        <option value="skipped">skipped</option>
                      </select>
                      <div className="ev">{it.evidence.map((r) => <code key={r}>{r}</code>)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <table className="evidence">
                <thead><tr><th>Source</th><th>Kind</th><th>Message</th><th>Author</th><th>Time</th></tr></thead>
                <tbody>
                  {events.map((e, i) => (
                    <tr key={e.id ?? i}>
                      <td><span className={`src src-${e.source}`}>{e.source}</span></td>
                      <td>{e.kind}</td>
                      <td className="msg">{e.message ?? e.title ?? ""}</td>
                      <td>{e.author ?? e.assignee ?? "—"}</td>
                      <td>{e.timestamp ? new Date(e.timestamp).toLocaleString() : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="panel">
            <h2>Export</h2>
            <div className="row">
              <input className="grow" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <textarea className="notes" placeholder="Notes…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="row">
              <button onClick={() => exportFile("md")}>Export Markdown</button>
              <button onClick={() => exportFile("json")}>Export JSON</button>
              <button onClick={() => exportFile("html")}>Export HTML</button>
            </div>
            {skipped.length > 0 && <div className="skipped"><b>Skipped:</b> {skipped.join(" · ")}</div>}
          </section>
        </>
      )}
    </div>
  );
}
