import { App, ItemView, Plugin, PluginSettingTab, Setting, TFile, Notice } from "obsidian";
import { collectEvents, buildRunbook, renderChecklistHtml } from "./src/lib";

const VIEW_TYPE = "evidence-runbook-view";

export default class EvidenceRunbookPlugin extends Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new EvidenceRunbookView(leaf, this));
    this.addCommand({
      id: "generate-runbook",
      name: "Generate runbook",
      callback: () => this.generate(),
    });
    this.addSettingTab(new EvidenceRunbookSettingTab(this.app, this));
  }

  async generate() {
    const files = this.app.vault.getFiles().filter((f) => /\.(log|txt|json|csv)$/i.test(f.path));
    const vaultFiles = await Promise.all(
      files.map(async (f) => ({ path: f.path, content: await this.app.vault.read(f) }))
    );
    const { checklist, markdown } = buildRunbook(vaultFiles);
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]?.view as EvidenceRunbookView | undefined;
    if (view) view.setChecklist(checklist, markdown);
    else await this.app.workspace.getRightLeaf(false)?.setViewState({ type: VIEW_TYPE, active: true });
    new Notice(`Runbook generated: ${checklist.stats.total} items`);
  }
}

class EvidenceRunbookView extends ItemView {
  private checklist: import("runbook-core").GeneratedChecklist | null = null;
  private markdown = "";

  constructor(leaf: any, private plugin: EvidenceRunbookPlugin) {
    super(leaf);
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Evidence runbook"; }
  getIcon() { return "list-checks"; }

  async onOpen() {
    this.contentEl.empty();
    this.contentEl.createEl("h3", { text: "Evidence runbook" });
    const btn = this.contentEl.createEl("button", { text: "Generate runbook" });
    btn.addEventListener("click", () => this.plugin.generate());
    this.render();
  }

  setChecklist(checklist: import("runbook-core").GeneratedChecklist, markdown: string) {
    this.checklist = checklist;
    this.markdown = markdown;
    this.render();
  }

  private render() {
    const container = this.contentEl.querySelector(".evidence-runbook-body") ?? this.contentEl.createDiv({ cls: "evidence-runbook-body" });
    container.empty();
    if (!this.checklist) {
      container.createEl("p", { text: "Run the command or click Generate to build a runbook from vault files." });
      return;
    }
    container.innerHTML = renderChecklistHtml(this.checklist);
    const copy = container.createEl("button", { text: "Copy markdown" });
    copy.addEventListener("click", () => {
      navigator.clipboard?.writeText(this.markdown);
      new Notice("Markdown copied to clipboard");
    });
  }

  async onClose() {}
}

class EvidenceRunbookSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: EvidenceRunbookPlugin) { super(app, plugin as any); }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Evidence runbook" });
    new Setting(containerEl).setName("Generate runbook").setDesc("Scan vault .log/.txt/.json/.csv files and build a checklist").addButton((b) => b.setButtonText("Generate").onClick(() => this.plugin.generate()));
  }
}

export { VIEW_TYPE };
