export type NoteType = "note" | "mom" | "idea" | "research" | "resource";

export interface PARAProject {
  name: string;
  path: string;
  status: "active" | "on-hold" | "done" | "archived";
  created: string;
  description?: string;
}

export interface PARATask {
  id: string;
  text: string;
  status: "todo" | "in-progress" | "done" | "cancelled";
  project: string;
  filePath: string;
  line: number;
  dueDate?: string;
  scheduledDate?: string;
}

export interface PARAHubSettings {
  projectsFolder: string;
  areasFolder: string;
  resourcesFolder: string;
  archiveFolder: string;
  inboxFolder: string;
}

export const DEFAULT_SETTINGS: PARAHubSettings = {
  projectsFolder: "01 Projects",
  areasFolder: "02 Areas",
  resourcesFolder: "03 Resources",
  archiveFolder: "04 Archive",
  inboxFolder: "00 Inbox",
};
