import { App, Modal, Plugin, PluginSettingTab, Setting, TFolder, normalizePath } from "obsidian";
import { PARAHubView, PARA_HUB_VIEW_TYPE } from "./PARAHubView";
import { DEFAULT_SETTINGS, PARAHubSettings, PARAProject } from "./types";

export default class PARAHubPlugin extends Plugin {
  settings: PARAHubSettings;

  async onload() {
    await this.loadSettings();

    this.registerView(PARA_HUB_VIEW_TYPE, (leaf) => new PARAHubView(leaf, this));

    this.addRibbonIcon("layout-dashboard", "PARA Hub", () => {
      this.activateView();
    });

    this.addCommand({
      id: "open-para-hub",
      name: "Open PARA Hub",
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: "create-project",
      name: "Create New Project",
      callback: () => this.createProject(),
    });

    this.addSettingTab(new PARAHubSettingTab(this.app, this));
  }

  async onunload() {
    this.app.workspace.detachLeavesOfType(PARA_HUB_VIEW_TYPE);
  }

  async activateView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(PARA_HUB_VIEW_TYPE)[0];

    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: PARA_HUB_VIEW_TYPE, active: true });
    }

    workspace.revealLeaf(leaf);
  }

  async loadProjects(): Promise<PARAProject[]> {
    const folder = this.app.vault.getAbstractFileByPath(
      normalizePath(this.settings.projectsFolder)
    );

    if (!folder || !(folder instanceof TFolder)) return [];

    return folder.children
      .filter((f): f is TFolder => f instanceof TFolder)
      .map((f) => ({
        name: f.name,
        path: f.path,
        status: "active",
        created: "",
      }));
  }

  async createProject() {
    new CreateProjectModal(this.app, async (name) => {
      const basePath = normalizePath(`${this.settings.projectsFolder}/${name}`);
      const subfolders = ["Tasks", "Notes", "MOM", "Ideas", "Research", "Resources"];

      await this.app.vault.createFolder(basePath).catch(() => {});
      for (const sub of subfolders) {
        await this.app.vault.createFolder(`${basePath}/${sub}`).catch(() => {});
      }

      const indexContent = `---\ncreated: ${new Date().toISOString().split("T")[0]}\ntype: project\nstatus: active\n---\n\n# ${name}\n\n## Deskripsi\n\n\n## Tujuan\n\n`;
      await this.app.vault.create(`${basePath}/_index.md`, indexContent);

      const leaf = this.app.workspace.getLeavesOfType(PARA_HUB_VIEW_TYPE)[0];
      if (leaf?.view instanceof PARAHubView) {
        await leaf.view.onOpen();
      }
    }).open();
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class CreateProjectModal extends Modal {
  onSubmit: (name: string) => void;
  inputEl: HTMLInputElement;

  constructor(app: App, onSubmit: (name: string) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h2", { text: "New Project" });

    this.inputEl = contentEl.createEl("input", {
      type: "text",
      placeholder: "Nama project...",
      cls: "para-hub__modal-input",
    });
    this.inputEl.style.cssText = "width:100%;padding:8px;margin:12px 0;font-size:16px;";
    this.inputEl.focus();

    this.inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.submit();
    });

    const btn = contentEl.createEl("button", { text: "Create Project" });
    btn.style.cssText = "width:100%;padding:8px;cursor:pointer;";
    btn.addEventListener("click", () => this.submit());
  }

  submit() {
    const name = this.inputEl.value.trim();
    if (!name) return;
    this.close();
    this.onSubmit(name);
  }

  onClose() {
    this.contentEl.empty();
  }
}

class PARAHubSettingTab extends PluginSettingTab {
  plugin: PARAHubPlugin;

  constructor(app: App, plugin: PARAHubPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "PARA Hub Settings" });

    const folders: { key: keyof PARAHubSettings; name: string }[] = [
      { key: "projectsFolder", name: "Projects Folder" },
      { key: "areasFolder", name: "Areas Folder" },
      { key: "resourcesFolder", name: "Resources Folder" },
      { key: "archiveFolder", name: "Archive Folder" },
      { key: "inboxFolder", name: "Inbox Folder" },
    ];

    for (const { key, name } of folders) {
      new Setting(containerEl)
        .setName(name)
        .addText((text) =>
          text
            .setValue(this.plugin.settings[key])
            .onChange(async (value) => {
              this.plugin.settings[key] = value;
              await this.plugin.saveSettings();
            })
        );
    }
  }
}
