export interface PARATaskStatus {
  id: string;
  char: string;   // single char untuk format - [x] di markdown
  label: string;
  icon: string;
}

export const BUILTIN_STATUS_IDS = [
  "todo", "in-progress", "in-review", "ready-for-testing", "testing", "on-hold", "done", "cancelled",
] as const;

export const DEFAULT_STATUSES: PARATaskStatus[] = [
  { id: "todo",              char: " ", label: "To Do",              icon: "○" },
  { id: "in-progress",       char: "/", label: "In Progress",        icon: "◑" },
  { id: "in-review",         char: "r", label: "In Review",          icon: "◈" },
  { id: "ready-for-testing", char: "q", label: "Ready for Testing",  icon: "⬡" },
  { id: "testing",           char: "t", label: "Testing",            icon: "⚗" },
  { id: "on-hold",           char: "h", label: "On Hold",            icon: "⊘" },
  { id: "done",              char: "x", label: "Done",               icon: "✓" },
  { id: "cancelled",         char: "-", label: "Cancelled",          icon: "✕" },
];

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
  status: string;
  blockedBy?: string;
  assignees?: string[];
  project: string;
  filePath: string;
  line: number;
  dueDate?: string;
  scheduledDate?: string;
}

export type AIProvider = "anthropic" | "openai" | "ollama" | "claude-code";

export interface PARAHubSettings {
  projectsFolder: string;
  areasFolder: string;
  resourcesFolder: string;
  archiveFolder: string;
  inboxFolder: string;
  taskStatuses: PARATaskStatus[];
  teamMembers: TeamMember[];
  // AI
  aiProvider: AIProvider;
  aiApiKey?: string;
  aiModel?: string;
  aiBaseUrl?: string;
  // MCP
  mcpEnabled: boolean;
  mcpPort: number;
}

export interface TeamMember {
  id: string;
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  avatar?: string;
  notes?: string;
}

export interface InboxFile {
  basename: string;
  path: string;
  created: number;
}

export type DashboardTab = "projects" | "kanban" | "calendar" | "areas" | "resources" | "inbox" | "review" | "people";

export interface FolderEntry {
  name: string;
  path: string;
  isFolder: boolean;
  modified?: number;
  childCount?: number;
}

export interface MOMParticipant {
  name: string;
  role: string;
  company: string;
}

export interface MOMActionItem {
  text: string;
  pic: string;
  deadline: string;
}

export interface MOMFormData {
  title: string;
  date: string;
  participants: MOMParticipant[];
  agenda: string[];
  discussion: string;
  decisions: string;
  actionItems: MOMActionItem[];
}

export const DEFAULT_SETTINGS: PARAHubSettings = {
  projectsFolder: "01 Projects",
  areasFolder: "02 Areas",
  resourcesFolder: "03 Resources",
  archiveFolder: "04 Archive",
  inboxFolder: "00 Inbox",
  taskStatuses: DEFAULT_STATUSES,
  teamMembers: [],
  aiProvider: "anthropic",
  mcpEnabled: false,
  mcpPort: 27123,
};
