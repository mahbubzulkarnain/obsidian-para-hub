import { ItemView, WorkspaceLeaf } from "obsidian";
import { Root, createRoot } from "react-dom/client";
import { StrictMode } from "react";
import { Dashboard } from "./components/Dashboard";
import type PARAHubPlugin from "./main";

export const PARA_HUB_VIEW_TYPE = "para-hub-view";

export class PARAHubView extends ItemView {
  root: Root | null = null;
  plugin: PARAHubPlugin;

  constructor(leaf: WorkspaceLeaf, plugin: PARAHubPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return PARA_HUB_VIEW_TYPE;
  }

  getDisplayText() {
    return "PARA Hub";
  }

  getIcon() {
    return "layout-dashboard";
  }

  async onOpen() {
    this.root = createRoot(this.containerEl.children[1]);
    this.root.render(
      <StrictMode>
        <Dashboard plugin={this.plugin} />
      </StrictMode>
    );
  }

  async onClose() {
    this.root?.unmount();
  }
}
