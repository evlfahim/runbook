# Changelog

## 0.1.0

Initial release.

- Git scanner: parse `git log --since` output into structured events (hash, author, message, files)
- Issue scanner: parse exported issues (JSON/CSV) into evidence events
- Log scanner: parse `.log`/`.txt` files into evidence events
- Deterministic rule engine mapping evidence patterns (error keywords, deploy commits, open issues) to checklist items with severity
- Checklist generator: dedupe, owner assignment from git author / issue assignee, evidence links
- Exporters: Markdown (Obsidian frontmatter + checklist), JSON session, HTML brief
- Local web UI (Vite + React): file picker / folder scan, evidence table, editable owner/status checklist, one-click export
- Obsidian plugin: sidebar panel + "Generate runbook" command, core logic separate from UI
- Optional local LLM enrichment hook (Ollama, off by default) with deterministic fallback
- CLI: `evidence-runbook scan <path> --export md|json|html` with `--out`, `--since`, `--title`, `--notes`, `--stdout`
- Session export: incident brief with summary, skipped files and notes
- Tests for the core scanner and checklist generator, CLI, web server and plugin
