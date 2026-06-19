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
  title: string;
  description?: string;
  status: string;
  priority?: "low" | "medium" | "high" | "urgent";
  project: string;
  filePath: string;
  line: number;

  // People
  assignees?: string[];
  reporter?: string;
  watchers?: string[];

  // Dates
  createdAt: string;
  updatedAt: string;
  dueDate?: string;
  startDate?: string;
  actualStart?: string;
  actualFinish?: string;

  // Time tracking
  timeEstimate?: number; // in minutes
  timeSpent?: number; // in minutes
  progress?: number; // 0-100

  // Planning & estimation
  storyPoints?: number;
  checklist?: ChecklistItem[];

  // Relationships
  parentTask?: string;
  subtasks?: string[];
  blockedBy?: string;
  blocks?: string[];
  relatedTasks?: { taskId: string; type: "blocks" | "relates_to" | "duplicates" }[];
  components?: string[];
  labels?: string[];
  epicLink?: string;

  // Rich content
  comments?: TaskComment[];
  attachments?: TaskAttachment[];

  // Custom fields
  customFields?: Record<string, any>;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface TaskAttachment {
  id: string;
  name: string;
  path: string;
  size: number;
  createdAt: string;
}

export interface ChangeRequest {
  id: string;
  title: string;
  status: "draft" | "submitted" | "approved" | "implementing" | "closed" | "rejected";
  priority: "low" | "medium" | "high" | "critical";
  impact: "low" | "medium" | "high" | "critical";
  requester: string;
  owner: string;
  approver?: string;
  createdAt: string;
  submittedAt?: string;
  approvedAt?: string;
  proposedStartDate?: string;

  // Content
  businessJustification: string;
  affectedSystems?: string[];
  risk?: string;
  downtime?: string;
  implementationPlan?: string;
  rollbackPlan?: string;

  // Approval
  approvalStatus: "pending" | "approved" | "rejected" | "modifications_requested";
  approvalComments?: string;

  // Linking
  linkedTasks?: string[];
  linkedRequirement?: string;
  relatedCRs?: string[];

  // Tracking
  filePath: string;
  updatedAt: string;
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
  // Task Template
  taskDescriptionTemplate?: string;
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
  preview: string;
  wordCount: number;
}

export type DashboardTab = "projects" | "kanban" | "calendar" | "areas" | "resources" | "inbox" | "review" | "people" | "changes";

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

export const DEFAULT_TASK_TEMPLATE = `## Problem / Context
Mengapa task ini ada? Apa dampak atau user pain point yang ingin diselesaikan?

## Scope
**In:** Apa yang termasuk dalam task ini
**Out:** Apa yang TIDAK termasuk atau di-defer

## Acceptance Criteria
- [ ] Kriteria 1 yang terukur dan dapat diverifikasi
- [ ] Kriteria 2
- [ ] Kriteria 3

## Approach / Notes
Bagaimana cara menyelesaikan task ini? Ada pendekatan spesifik, library, atau gotchas yang perlu diperhatikan?

## Checklist (jika task besar)
- [ ] Subtask 1
- [ ] Subtask 2`;

export const DEFAULT_SETTINGS: PARAHubSettings = {
  projectsFolder: "01 Projects",
  areasFolder: "02 Areas",
  resourcesFolder: "03 Resources",
  archiveFolder: "04 Archive",
  inboxFolder: "00 Inbox",
  taskStatuses: DEFAULT_STATUSES,
  teamMembers: [],
  taskDescriptionTemplate: DEFAULT_TASK_TEMPLATE,
  aiProvider: "anthropic",
  mcpEnabled: false,
  mcpPort: 27123,
};
