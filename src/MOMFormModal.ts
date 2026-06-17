import { Modal } from "obsidian";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MOMForm } from "./components/MOMForm";
import type PARAHubPlugin from "./main";
import type { MOMFormData } from "./types";

export class MOMFormModal extends Modal {
  private plugin: PARAHubPlugin;
  private projectPath: string;
  private root: Root | null = null;

  constructor(plugin: PARAHubPlugin, projectPath: string) {
    super(plugin.app);
    this.plugin = plugin;
    this.projectPath = projectPath;
  }

  onOpen() {
    this.modalEl.addClass("para-hub__mom-modal-el");
    this.contentEl.empty();

    const date = new Date().toISOString().split("T")[0];

    const onSubmit = async (data: MOMFormData) => {
      this.close();
      await this.plugin.createMOMFromForm(this.projectPath, data);
    };

    const onCancel = () => this.close();

    this.root = createRoot(this.contentEl);
    this.root.render(
      createElement(MOMForm, {
        teamMembers: this.plugin.settings.teamMembers,
        defaultDate: date,
        onSubmit,
        onCancel,
      })
    );
  }

  onClose() {
    this.root?.unmount();
    this.root = null;
    this.contentEl.empty();
  }
}
