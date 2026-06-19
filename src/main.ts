import { App, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder, normalizePath, requestUrl } from "obsidian";
import { MCPServer } from "./mcp/MCPServer";
import { MOMFormModal } from "./MOMFormModal";
import { PARAHubView, PARA_HUB_VIEW_TYPE } from "./PARAHubView";
import { AIProvider, BUILTIN_STATUS_IDS, ChangeRequest, DEFAULT_SETTINGS, DEFAULT_STATUSES, FolderEntry, InboxFile, MOMFormData, PARAHubSettings, PARAProject, PARATask, PARATaskStatus, TeamMember } from "./types";
import { buildMOMMarkdown } from "./utils";

type FolderSettingKey = "projectsFolder" | "areasFolder" | "resourcesFolder" | "archiveFolder" | "inboxFolder";

function buildTaskRawText(text: string, blockedBy?: string, assignees?: string[], dueDate?: string, scheduledDate?: string): string {
  let raw = text;
  if (blockedBy) raw += ` [blocked::${blockedBy}]`;
  if (assignees?.length) raw += ` [assignees::${assignees.join(",")}]`;
  if (dueDate) raw += ` [due::${dueDate}]`;
  if (scheduledDate) raw += ` [scheduled::${scheduledDate}]`;
  return raw;
}

function updateFrontmatter(content: string, updates: Record<string, any>): string {
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fmMatch) {
    const newFm = Object.entries(updates).map(([k, v]) => {
      if (typeof v === "string") return `${k}: "${v}"`;
      return `${k}: ${v}`;
    }).join("\n");
    return `---\n${newFm}\n---\n${content}`;
  }

  const fm = fmMatch[1];
  let newFm = fm;
  for (const [key, value] of Object.entries(updates)) {
    const regex = new RegExp(`^${key}:.*$`, "m");
    const formatted = typeof value === "string" ? `"${value}"` : value;
    if (regex.test(newFm)) {
      newFm = newFm.replace(regex, `${key}: ${formatted}`);
    } else {
      newFm += `\n${key}: ${formatted}`;
    }
  }
  return content.replace(/^---\n[\s\S]*?\n---\n/, `---\n${newFm}\n---\n`);
}

function extractPreview(content: string): string {
  const body = content.replace(/^---[\s\S]*?---\n?/, "");
  for (const line of body.split("\n")) {
    const text = line.replace(/^#{1,6}\s+/, "").replace(/[*_`>~]/g, "").trim();
    if (text.length > 2) return text.slice(0, 120);
  }
  return "";
}

function countWords(content: string): number {
  return content.replace(/^---[\s\S]*?---\n?/, "").trim().split(/\s+/).filter(Boolean).length;
}

export default class PARAHubPlugin extends Plugin {
  settings: PARAHubSettings;
  private mcpServer: MCPServer | null = null;

  async onload() {
    await this.loadSettings();
    await this.migrateTaskDescriptions();
    if (this.settings.mcpEnabled) this.startMCP();

    this.registerView(PARA_HUB_VIEW_TYPE, (leaf) => new PARAHubView(leaf, this));

    this.addRibbonIcon("layout-dashboard", "PARA Hub", () => this.activateView());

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

    this.addCommand({
      id: "quick-capture",
      name: "Quick Capture",
      callback: async () => {
        const projects = await this.loadProjects();
        new QuickCaptureModal(this.app, this, projects).open();
      },
    });

    this.addCommand({
      id: "rapikan-mom",
      name: "Rapikan MOM dengan AI",
      callback: async () => {
        const file = this.app.workspace.getActiveFile();
        if (!file) { new Notice("Tidak ada file yang aktif."); return; }
        if (!file.path.includes("/MOM/")) { new Notice("File ini bukan MOM."); return; }
        await this.rapikanMOM(file);
      },
    });

    // Auto-inject MOM template saat file baru dibuat di folder MOM
    this.registerEvent(
      this.app.vault.on("create", async (file) => {
        if (!(file instanceof TFile) || file.extension !== "md") return;
        if (!file.path.includes("/MOM/")) return;
        const content = await this.app.vault.read(file);
        if (content.trim().length > 0) return;
        const date = new Date().toISOString().split("T")[0];
        const template = [
          `---`,
          `date: ${date}`,
          `type: mom`,
          `---`,
          ``,
          `# MOM — ${date}`,
          ``,
          `**Peserta:**`,
          ``,
          `**Agenda:**`,
          ``,
          `**Pembahasan:**`,
          ``,
          `**Keputusan:**`,
          ``,
          `**Action Items:**`,
          `- [ ] `,
          ``,
        ].join("\n");
        await this.app.vault.modify(file, template);
      })
    );


    this.addSettingTab(new PARAHubSettingTab(this.app, this));
  }

  async onunload() {
    this.app.workspace.detachLeavesOfType(PARA_HUB_VIEW_TYPE);
    this.stopMCP();
  }

  startMCP() {
    this.stopMCP();
    try {
      this.mcpServer = new MCPServer(this, this.settings.mcpPort);
      new Notice(`✓ PARA Hub MCP Server berjalan di port ${this.settings.mcpPort}`);
    } catch (e) {
      new Notice(`❌ MCP Server gagal start: ${e}`);
    }
  }

  stopMCP() {
    if (this.mcpServer) {
      this.mcpServer.stop();
      this.mcpServer = null;
    }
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
    const folder = this.app.vault.getAbstractFileByPath(normalizePath(this.settings.projectsFolder));
    if (!folder || !(folder instanceof TFolder)) return [];
    return folder.children
      .filter((f): f is TFolder => f instanceof TFolder)
      .map((f) => ({ name: f.name, path: f.path, status: "active", created: "" }));
  }

  async createProject(onCreated?: () => void) {
    new CreateProjectModal(this.app, async (name) => {
      const basePath = normalizePath(`${this.settings.projectsFolder}/${name}`);
      const subfolders = ["Tasks", "Notes", "MOM", "Ideas", "Research", "Resources"];
      await this.app.vault.createFolder(basePath).catch(() => {});
      for (const sub of subfolders) {
        await this.app.vault.createFolder(`${basePath}/${sub}`).catch(() => {});
      }
      const date = new Date().toISOString().split("T")[0];
      const indexContent = `---\ncreated: ${date}\ntype: project\nstatus: active\n---\n\n# ${name}\n\n## Deskripsi\n\n\n## Tujuan\n\n`;
      await this.app.vault.create(`${basePath}/_index.md`, indexContent);
      onCreated?.();
    }).open();
  }

  private async migrateTaskDescriptions(): Promise<void> {
    const projectsFolder = this.app.vault.getAbstractFileByPath(normalizePath(this.settings.projectsFolder));
    if (!projectsFolder || !(projectsFolder instanceof TFolder)) return;

    const migrateFolder = async (folder: TFolder) => {
      for (const file of folder.children) {
        if (file instanceof TFolder) {
          await migrateFolder(file);
        } else if (file instanceof TFile && file.extension === "md" && file.path.includes("/Tasks/")) {
          const content = await this.app.vault.read(file);
          const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
          if (!fmMatch) continue;

          const lines = fmMatch[1].split("\n");
          let hasDescription = false;
          let descriptionValue = "";

          for (const line of lines) {
            const [key, ...rest] = line.split(":");
            if (key?.trim() === "description" && rest.length) {
              hasDescription = true;
              descriptionValue = rest.join(":").trim();
              if (descriptionValue.startsWith('"') && descriptionValue.endsWith('"')) {
                descriptionValue = descriptionValue.slice(1, -1);
              }
              break;
            }
          }

          if (hasDescription && descriptionValue) {
            const body = content.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
            if (!body) {
              const newFm = fmMatch[1].replace(/^description:.*$/m, "").replace(/\n\n+/g, "\n").trim();
              const newContent = `---\n${newFm}\n---\n\n${descriptionValue}`;
              await this.app.vault.modify(file, newContent);
            }
          }
        }
      }
    };

    await migrateFolder(projectsFolder);
  }

  async loadTasks(projectPath: string): Promise<PARATask[]> {
    const folderPath = normalizePath(`${projectPath}/Tasks`);
    const folder = this.app.vault.getAbstractFileByPath(folderPath);
    if (!folder || !(folder instanceof TFolder)) return [];

    const tasks: PARATask[] = [];
    console.log(`[PARA Hub] Loading tasks from ${folderPath}, files count: ${folder.children.length}`);
    for (const file of folder.children) {
      if (!(file instanceof TFile) || file.extension !== "md" || file.basename === "_index") continue;
      console.log(`[PARA Hub] Found task file: ${file.path}`);

      const content = await this.app.vault.read(file);
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
      const frontmatter: Record<string, any> = {};

      if (fmMatch) {
        const lines = fmMatch[1].split("\n");
        for (const line of lines) {
          const [key, ...rest] = line.split(":");
          if (key && rest.length) {
            const val = rest.join(":").trim();
            if (val.startsWith('"') && val.endsWith('"')) {
              frontmatter[key.trim()] = val.slice(1, -1);
            } else if (val === "true") {
              frontmatter[key.trim()] = true;
            } else if (val === "false") {
              frontmatter[key.trim()] = false;
            } else {
              frontmatter[key.trim()] = val;
            }
          }
        }
      }

      const body = content.replace(/^---\n[\s\S]*?\n---\n/, "").trim();

      const parseList = (val: any) => typeof val === "string" ? val.split(",").map((s: string) => s.trim()).filter(Boolean) : Array.isArray(val) ? val : [];
      const parseNumber = (val: any) => typeof val === "number" ? val : typeof val === "string" ? parseInt(val) : undefined;

      tasks.push({
        id: file.path,
        title: frontmatter.title || file.basename,
        description: body || undefined,
        status: frontmatter.status || "todo",
        priority: frontmatter.priority || "medium",
        project: projectPath,
        filePath: file.path,
        line: 0,

        // People
        assignees: parseList(frontmatter.assignees),
        reporter: frontmatter.reporter,
        watchers: parseList(frontmatter.watchers),

        // Dates
        createdAt: frontmatter.createdAt || frontmatter.created || new Date().toISOString().split("T")[0],
        updatedAt: frontmatter.updatedAt || new Date().toISOString().split("T")[0],
        dueDate: frontmatter.dueDate,
        startDate: frontmatter.startDate,
        actualStart: frontmatter.actualStart,
        actualFinish: frontmatter.actualFinish,

        // Time tracking
        timeEstimate: parseNumber(frontmatter.timeEstimate),
        timeSpent: parseNumber(frontmatter.timeSpent),
        progress: parseNumber(frontmatter.progress),

        // Planning
        storyPoints: parseNumber(frontmatter.storyPoints),

        // Relationships
        parentTask: frontmatter.parentTask,
        subtasks: parseList(frontmatter.subtasks),
        blockedBy: frontmatter.blockedBy,
        blocks: parseList(frontmatter.blocks),
        components: parseList(frontmatter.components),
        labels: parseList(frontmatter.labels),
        epicLink: frontmatter.epicLink,
      });
    }

    return tasks;
  }

  async createTask(projectPath: string, text: string, statusId?: string, taskData?: Partial<PARATask>): Promise<string> {
    const folderPath = normalizePath(`${projectPath}/Tasks`);
    await this.app.vault.createFolder(folderPath).catch(() => {});

    const safeName = text.substring(0, 50).replace(/[\\/:*?"<>|]/g, "-").trim();
    const timestamp = Date.now();
    const fileName = `${safeName}-${timestamp}.md`;
    const filePath = normalizePath(`${folderPath}/${fileName}`);

    const now = new Date().toISOString().split("T")[0];
    const status = statusId || "todo";

    const fm = {
      title: text,
      status,
      priority: taskData?.priority || "medium",
      createdAt: now,
      updatedAt: now,
      ...(taskData?.dueDate && { dueDate: taskData.dueDate }),
      ...(taskData?.startDate && { startDate: taskData.startDate }),
      ...(taskData?.storyPoints && { storyPoints: taskData.storyPoints }),
      ...(taskData?.timeEstimate && { timeEstimate: taskData.timeEstimate }),
      ...(taskData?.assignees?.length && { assignees: taskData.assignees.join(", ") }),
      ...(taskData?.labels?.length && { labels: taskData.labels.join(", ") }),
    };

    const fmStr = Object.entries(fm)
      .map(([k, v]) => {
        if (typeof v === "string") return `${k}: "${v}"`;
        return `${k}: ${v}`;
      })
      .join("\n");

    const body = taskData?.description || "";
    const content = `---\n${fmStr}\n---\n${body ? "\n" + body : ""}`;
    await this.app.vault.create(filePath, content);
    return filePath;
  }

  async updateTaskStatus(task: PARATask, statusId: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);
    const updated = updateFrontmatter(content, { status: statusId });
    await this.app.vault.modify(file, updated);
  }

  async setTaskBlocker(task: PARATask, blockerText: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);
    const updated = updateFrontmatter(content, { blockedBy: blockerText });
    await this.app.vault.modify(file, updated);
  }

  async clearTaskBlocker(task: PARATask): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    let content = await this.app.vault.read(file);
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
    if (fmMatch) {
      const newFm = fmMatch[1].replace(/^blockedBy:.*$/m, "").replace(/\n\n+/g, "\n").trim();
      content = content.replace(/^---\n[\s\S]*?\n---\n/, `---\n${newFm}\n---\n`);
    }
    await this.app.vault.modify(file, content);
  }

  async setTaskAssignees(task: PARATask, assigneeIds: string[]): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);
    const value = assigneeIds.length ? assigneeIds.join(", ") : "";
    const updated = updateFrontmatter(content, { assignees: value });
    await this.app.vault.modify(file, updated);
  }

  async setTaskDueDate(task: PARATask, dueDate: string | undefined): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);
    if (dueDate) {
      const updated = updateFrontmatter(content, { dueDate });
      await this.app.vault.modify(file, updated);
    } else {
      let newContent = content;
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
      if (fmMatch) {
        const newFm = fmMatch[1].replace(/^dueDate:.*$/m, "").replace(/\n\n+/g, "\n").trim();
        newContent = content.replace(/^---\n[\s\S]*?\n---\n/, `---\n${newFm}\n---\n`);
      }
      await this.app.vault.modify(file, newContent);
    }
  }

  async updateTaskField(task: PARATask, field: string, value: any): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);

    if (field === "description") {
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
      const frontmatter = fmMatch ? fmMatch[0] : "---\n---\n";
      const newBody = value || "";
      const newContent = frontmatter + (newBody ? "\n" + newBody : "");
      await this.app.vault.modify(file, newContent);
    } else if (value === undefined || value === null || value === "") {
      let newContent = content;
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
      if (fmMatch) {
        const newFm = fmMatch[1].replace(new RegExp(`^${field}:.*$`, "m"), "").replace(/\n\n+/g, "\n").trim();
        newContent = content.replace(/^---\n[\s\S]*?\n---\n/, `---\n${newFm}\n---\n`);
      }
      await this.app.vault.modify(file, newContent);
    } else {
      const formatted = Array.isArray(value) ? value.join(", ") : typeof value === "string" ? `"${value}"` : value;
      const updated = updateFrontmatter(content, { [field]: formatted });
      await this.app.vault.modify(file, updated);
    }
  }

  async deleteTask(task: PARATask): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(task.filePath);
    if (!file || !(file instanceof TFile)) return;
    await this.app.vault.delete(file);
  }

  async createMemberFile(member: any): Promise<string> {
    const folderPath = normalizePath("People");
    await this.app.vault.createFolder(folderPath).catch(() => {});

    const safeName = member.name.replace(/[\\/:*?"<>|]/g, "-").trim();
    const fileName = `${safeName}.md`;
    const filePath = normalizePath(`${folderPath}/${fileName}`);

    const fm = {
      id: member.id,
      name: member.name,
      ...(member.role && { role: member.role }),
      ...(member.email && { email: member.email }),
      ...(member.phone && { phone: member.phone }),
      ...(member.notes && { notes: member.notes }),
      createdAt: new Date().toISOString().split("T")[0],
    };

    const fmStr = Object.entries(fm)
      .map(([k, v]) => {
        if (typeof v === "string") return `${k}: "${v}"`;
        return `${k}: ${v}`;
      })
      .join("\n");

    const content = `---\n${fmStr}\n---\n\n## Info\n\n- **Name:** ${member.name}\n${member.role ? `- **Role:** ${member.role}\n` : ""}${member.email ? `- **Email:** ${member.email}\n` : ""}${member.phone ? `- **Phone:** ${member.phone}\n` : ""}${member.notes ? `- **Notes:** ${member.notes}\n` : ""}\n\n## Tasks\n\n(Member tasks will be listed here)\n`;
    await this.app.vault.create(filePath, content);
    return filePath;
  }

  async createChangeRequest(title: string, requester: string, owner: string): Promise<string> {
    const folderPath = normalizePath("ChangeRequests");
    await this.app.vault.createFolder(folderPath).catch(() => {});

    const crId = `CR-${Date.now().toString(36).toUpperCase()}`;
    const safeName = title.substring(0, 50).replace(/[\\/:*?"<>|]/g, "-").trim();
    const fileName = `${crId}-${safeName}.md`;
    const filePath = normalizePath(`${folderPath}/${fileName}`);

    const now = new Date().toISOString().split("T")[0];
    const fm = {
      id: crId,
      title,
      status: "draft",
      priority: "medium",
      impact: "medium",
      requester,
      owner,
      createdAt: now,
      updatedAt: now,
      approvalStatus: "pending",
    };

    const fmStr = Object.entries(fm)
      .map(([k, v]) => {
        if (typeof v === "string") return `${k}: "${v}"`;
        return `${k}: ${v}`;
      })
      .join("\n");

    const content = `---\n${fmStr}\n---\n\n## Business Justification\n\n(Add justification here)\n\n## Impact Analysis\n\n- **Affected Systems:** \n- **Risk Level:** \n- **Downtime:** \n\n## Implementation Plan\n\n(Step-by-step plan)\n\n## Rollback Plan\n\n(How to revert if fails)\n`;
    await this.app.vault.create(filePath, content);
    return filePath;
  }

  async loadChangeRequests(): Promise<ChangeRequest[]> {
    const folderPath = normalizePath("ChangeRequests");
    const folder = this.app.vault.getAbstractFileByPath(folderPath);
    if (!folder || !(folder instanceof TFolder)) return [];

    const crs: ChangeRequest[] = [];
    for (const file of folder.children) {
      if (!(file instanceof TFile) || file.extension !== "md") continue;

      const content = await this.app.vault.read(file);
      const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
      const frontmatter: Record<string, any> = {};

      if (fmMatch) {
        const lines = fmMatch[1].split("\n");
        for (const line of lines) {
          const [key, ...rest] = line.split(":");
          if (key && rest.length) {
            const val = rest.join(":").trim();
            if (val.startsWith('"') && val.endsWith('"')) {
              frontmatter[key.trim()] = val.slice(1, -1);
            } else {
              frontmatter[key.trim()] = val;
            }
          }
        }
      }

      crs.push({
        id: frontmatter.id || file.basename,
        title: frontmatter.title || file.basename,
        status: frontmatter.status || "draft",
        priority: frontmatter.priority || "medium",
        impact: frontmatter.impact || "medium",
        requester: frontmatter.requester || "",
        owner: frontmatter.owner || "",
        approver: frontmatter.approver,
        createdAt: frontmatter.createdAt || new Date().toISOString().split("T")[0],
        submittedAt: frontmatter.submittedAt,
        approvedAt: frontmatter.approvedAt,
        proposedStartDate: frontmatter.proposedStartDate,
        businessJustification: frontmatter.businessJustification || "",
        affectedSystems: (frontmatter.affectedSystems || "").split(",").map((s: string) => s.trim()).filter(Boolean),
        risk: frontmatter.risk,
        downtime: frontmatter.downtime,
        implementationPlan: frontmatter.implementationPlan,
        rollbackPlan: frontmatter.rollbackPlan,
        approvalStatus: frontmatter.approvalStatus || "pending",
        approvalComments: frontmatter.approvalComments,
        linkedTasks: (frontmatter.linkedTasks || "").split(",").map((s: string) => s.trim()).filter(Boolean),
        linkedRequirement: frontmatter.linkedRequirement,
        relatedCRs: (frontmatter.relatedCRs || "").split(",").map((s: string) => s.trim()).filter(Boolean),
        filePath: file.path,
        updatedAt: frontmatter.updatedAt || new Date().toISOString().split("T")[0],
      });
    }

    return crs;
  }

  async updateChangeRequest(cr: ChangeRequest, updates: Partial<ChangeRequest>): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(cr.filePath);
    if (!file || !(file instanceof TFile)) return;
    const content = await this.app.vault.read(file);

    const updated = {
      ...cr,
      ...updates,
      updatedAt: new Date().toISOString().split("T")[0],
    };

    const fm = {
      id: updated.id,
      title: updated.title,
      status: updated.status,
      priority: updated.priority,
      impact: updated.impact,
      requester: updated.requester,
      owner: updated.owner,
      ...(updated.approver && { approver: updated.approver }),
      createdAt: updated.createdAt,
      ...(updated.submittedAt && { submittedAt: updated.submittedAt }),
      ...(updated.approvedAt && { approvedAt: updated.approvedAt }),
      ...(updated.proposedStartDate && { proposedStartDate: updated.proposedStartDate }),
      ...(updated.businessJustification && { businessJustification: updated.businessJustification }),
      ...(updated.affectedSystems?.length && { affectedSystems: updated.affectedSystems.join(", ") }),
      ...(updated.risk && { risk: updated.risk }),
      ...(updated.downtime && { downtime: updated.downtime }),
      ...(updated.implementationPlan && { implementationPlan: updated.implementationPlan }),
      ...(updated.rollbackPlan && { rollbackPlan: updated.rollbackPlan }),
      approvalStatus: updated.approvalStatus,
      ...(updated.approvalComments && { approvalComments: updated.approvalComments }),
      ...(updated.linkedTasks?.length && { linkedTasks: updated.linkedTasks.join(", ") }),
      ...(updated.linkedRequirement && { linkedRequirement: updated.linkedRequirement }),
      ...(updated.relatedCRs?.length && { relatedCRs: updated.relatedCRs.join(", ") }),
      updatedAt: updated.updatedAt,
    };

    const fmStr = Object.entries(fm)
      .map(([k, v]) => {
        if (typeof v === "string") return `${k}: "${v}"`;
        return `${k}: ${v}`;
      })
      .join("\n");

    const newContent = content.replace(/^---\n[\s\S]*?\n---\n/, `---\n${fmStr}\n---\n`);
    await this.app.vault.modify(file, newContent);
  }

  async approveChangeRequest(cr: ChangeRequest, approver: string, comments: string): Promise<void> {
    const now = new Date().toISOString().split("T")[0];
    await this.updateChangeRequest(cr, {
      status: "approved",
      approver,
      approvalStatus: "approved",
      approvalComments: comments,
      approvedAt: now,
    });

    // Auto-create linked tasks from implementation plan
    if (cr.owner && cr.implementationPlan) {
      const taskTitle = `Implement: ${cr.title}`;
      const taskData = {
        description: cr.implementationPlan,
        priority: cr.priority as any,
        dueDate: cr.proposedStartDate,
        assignees: [cr.owner],
        labels: ["CR-Implementation"],
      };
      const projects = await this.loadProjects();
      if (projects.length > 0) {
        const taskPath = await this.createTask(projects[0].path, taskTitle, "in-progress", taskData);
        // Link CR to task
        const taskId = taskPath.split("/").pop()?.replace(".md", "") || "";
        await this.updateChangeRequest(cr, { linkedTasks: [...(cr.linkedTasks || []), taskId] });
      }
    }
  }

  async loadAllTasks(): Promise<PARATask[]> {
    const projects = await this.loadProjects();
    const nested = await Promise.all(projects.map((p) => this.loadTasks(p.path)));
    return nested.flat();
  }

  async loadFolderContents(folderPath: string): Promise<FolderEntry[]> {
    const folder = this.app.vault.getAbstractFileByPath(normalizePath(folderPath));
    if (!folder || !(folder instanceof TFolder)) return [];
    return folder.children
      .filter((f) => f instanceof TFolder || (f instanceof TFile && f.extension === "md"))
      .sort((a, b) => {
        if (a instanceof TFolder && b instanceof TFile) return -1;
        if (a instanceof TFile && b instanceof TFolder) return 1;
        return a.name.localeCompare(b.name);
      })
      .map((f) => {
        if (f instanceof TFolder) {
          const mdCount = f.children.filter((c): c is TFile => c instanceof TFile && c.extension === "md").length;
          return { name: f.name, path: f.path, isFolder: true, childCount: mdCount };
        }
        const file = f as TFile;
        return { name: file.basename, path: file.path, isFolder: false, modified: file.stat.mtime };
      });
  }

  async createMOM(projectPath: string, title?: string): Promise<void> {
    const date = new Date().toISOString().split("T")[0];
    const safeName = title ? title.replace(/[\\/:*?"<>|]/g, "-").trim() : "Meeting";
    const filePath = normalizePath(`${projectPath}/MOM/${date} ${safeName}.md`);
    await this.app.vault.createFolder(normalizePath(`${projectPath}/MOM`)).catch(() => {});
    const existing = this.app.vault.getAbstractFileByPath(filePath);
    if (existing instanceof TFile) {
      await this.openFile(filePath);
    } else {
      // buat kosong — auto-template hook di onload() akan mengisi isinya
      await this.app.vault.create(filePath, "");
      await this.openFile(filePath);
    }
  }

  openMOMForm(projectPath: string) {
    new MOMFormModal(this, projectPath).open();
  }

  async createMOMFromForm(projectPath: string, data: MOMFormData): Promise<void> {
    const markdown = buildMOMMarkdown(data);
    const safeName = (data.title || "Meeting").replace(/[\\/:*?"<>|]/g, "-").trim();
    const filePath = normalizePath(`${projectPath}/MOM/${data.date} ${safeName}.md`);
    await this.app.vault.createFolder(normalizePath(`${projectPath}/MOM`)).catch(() => {});
    const existing = this.app.vault.getAbstractFileByPath(filePath);
    if (existing instanceof TFile) {
      await this.openFile(filePath);
    } else {
      const contentWithLinks = await this.extractAndCreateTasksFromMOM(projectPath, markdown);
      await this.app.vault.create(filePath, contentWithLinks);
      await this.openFile(filePath);
    }
  }

  async createFolderNote(folderPath: string, noteName: string): Promise<void> {
    const date = new Date().toISOString().split("T")[0];
    const safeName = noteName.replace(/[\\/:*?"<>|]/g, "-").trim();
    const filePath = normalizePath(`${folderPath}/${safeName}.md`);
    await this.app.vault.createFolder(normalizePath(folderPath)).catch(() => {});
    const existing = this.app.vault.getAbstractFileByPath(filePath);
    if (existing instanceof TFile) {
      await this.openFile(filePath);
    } else {
      await this.app.vault.create(filePath, `---\ncreated: ${date}\n---\n\n# ${noteName}\n\n`);
      await this.openFile(filePath);
    }
  }

  async extractAndCreateTasksFromMOM(projectPath: string, momContent: string): Promise<string> {
    const actionItemsMatch = momContent.match(/(\*\*Action Items:\*\*)([\s\S]*?)(?=\n\*\*|\n#|$)/);
    if (!actionItemsMatch) return momContent;

    const beforeAction = momContent.substring(0, actionItemsMatch.index! + actionItemsMatch[1].length);
    const actionItemsText = actionItemsMatch[2];
    const afterAction = momContent.substring(actionItemsMatch.index! + actionItemsMatch[0].length);

    const taskRegex = /^[-•]\s*\[?\s*\]?\s*(.+?)(?:\s*\(([^)]*due[^)]*)\))?$/gm;

    const taskLinks: { original: string; withLink: string }[] = [];
    let match;

    while ((match = taskRegex.exec(actionItemsText)) !== null) {
      const taskText = match[1].trim();
      if (!taskText) continue;

      const dueDatePart = match[2];
      let dueDate: string | undefined;

      if (dueDatePart) {
        const dateMatch = dueDatePart.match(/(\d{4}-\d{2}-\d{2})/);
        if (dateMatch) dueDate = dateMatch[1];
      }

      const safeName = taskText.substring(0, 50).replace(/[\\/:*?"<>|]/g, "-").trim();
      const timestamp = Date.now();
      const fileName = `${safeName}-${timestamp}.md`;
      const filePath = normalizePath(`${projectPath}/Tasks/${fileName}`);

      await this.app.vault.createFolder(normalizePath(`${projectPath}/Tasks`)).catch(() => {});

      const status = "todo";
      const dueDateLine = dueDate ? `dueDate: ${dueDate}\n` : "";
      const content = `---\ntitle: "${taskText}"\nstatus: ${status}\ncreated: ${new Date().toISOString().split("T")[0]}\n${dueDateLine}---\n\n`;

      await this.app.vault.create(filePath, content).catch(() => {});

      const relativePath = filePath.replace(projectPath + "/", "");
      const originalLine = match[0];
      const withLink = `${originalLine} [[${relativePath}|🔗]]`;
      taskLinks.push({ original: originalLine, withLink });
    }

    let updatedActionItems = actionItemsText;
    for (const { original, withLink } of taskLinks) {
      updatedActionItems = updatedActionItems.replace(original, withLink);
    }

    return beforeAction + updatedActionItems + afterAction;
  }

  async createSubFolder(parentPath: string, folderName: string): Promise<void> {
    const safeName = folderName.replace(/[\\/:*?"<>|]/g, "-").trim();
    await this.app.vault.createFolder(normalizePath(`${parentPath}/${safeName}`)).catch(() => {});
  }

  async loadInboxFiles(): Promise<InboxFile[]> {
    const folder = this.app.vault.getAbstractFileByPath(normalizePath(this.settings.inboxFolder));
    if (!folder || !(folder instanceof TFolder)) return [];
    const mdFiles = folder.children
      .filter((f): f is TFile => f instanceof TFile && f.extension === "md")
      .sort((a, b) => b.stat.ctime - a.stat.ctime);
    return await Promise.all(
      mdFiles.map(async (f) => {
        const content = await this.app.vault.cachedRead(f);
        return {
          basename: f.basename,
          path: f.path,
          created: f.stat.ctime,
          preview: extractPreview(content),
          wordCount: countWords(content),
        };
      })
    );
  }

  async moveInboxFile(filePath: string, targetFolder: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(filePath));
    if (!(file instanceof TFile)) return;
    await this.app.vault.createFolder(normalizePath(targetFolder)).catch(() => {});
    await this.app.vault.rename(file, normalizePath(`${targetFolder}/${file.name}`));
  }

  async deleteInboxFile(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (file instanceof TFile) await this.app.vault.trash(file, true);
  }

  async openFile(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (file instanceof TFile) {
      await this.app.workspace.getLeaf(false).openFile(file);
    }
  }

  async quickCapture(text: string, type: string, dest: string): Promise<void> {
    const date = new Date().toISOString().split("T")[0];
    const safeTitle = text.slice(0, 50).replace(/[\\/:*?"<>|]/g, "-");

    if (dest === "inbox") {
      if (type === "task") {
        const filePath = normalizePath(`${this.settings.inboxFolder}/inbox.md`);
        const file = this.app.vault.getAbstractFileByPath(filePath);
        await this.app.vault.createFolder(normalizePath(this.settings.inboxFolder)).catch(() => {});
        if (!file) {
          await this.app.vault.create(filePath, `# Inbox\n\n- [ ] ${text}\n`);
        } else if (file instanceof TFile) {
          const content = await this.app.vault.read(file);
          await this.app.vault.modify(file, content.trimEnd() + `\n- [ ] ${text}\n`);
        }
      } else {
        const icon = type === "idea" ? "💡 " : "";
        const filePath = normalizePath(`${this.settings.inboxFolder}/${date}-${safeTitle}.md`);
        await this.app.vault.createFolder(normalizePath(this.settings.inboxFolder)).catch(() => {});
        await this.app.vault.create(filePath, `---\ncreated: ${date}\ntype: ${type}\n---\n\n# ${icon}${text}\n\n`).catch(() => {});
      }
    } else if (dest.startsWith("project:")) {
      const projectPath = dest.slice("project:".length);
      if (type === "task") {
        await this.createTask(projectPath, text);
      } else {
        const subfolder = type === "idea" ? "Ideas" : "Notes";
        const filePath = normalizePath(`${projectPath}/${subfolder}/${date}-${safeTitle}.md`);
        await this.app.vault.create(filePath, `---\ncreated: ${date}\ntype: ${type}\n---\n\n# ${text}\n\n`).catch(() => {});
      }
    }
  }

  async createNote(path: string, content: string): Promise<void> {
    const dir = normalizePath(path.split("/").slice(0, -1).join("/"));
    await this.app.vault.createFolder(dir).catch(() => {});
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (file instanceof TFile) {
      await this.openFile(path);
    } else {
      await this.app.vault.create(normalizePath(path), content);
      await this.openFile(path);
    }
  }

  async callAI(systemPrompt: string, userPrompt: string): Promise<string> {
    const { aiProvider = "anthropic", aiApiKey, aiModel, aiBaseUrl } = this.settings;

    if (aiProvider === "claude-code") {
      // Jalankan Claude Code CLI sebagai subprocess (perlu `claude login` sekali)
      const { execFile } = require("child_process") as typeof import("child_process");
      const { promisify } = require("util") as typeof import("util");
      const execFileAsync = promisify(execFile);
      const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${userPrompt}` : userPrompt;
      const cliBin = (this.settings.aiBaseUrl?.trim()) || "claude";
      try {
        const { stdout } = await execFileAsync(cliBin, ["-p", fullPrompt], {
          timeout: 120000,
          maxBuffer: 1024 * 1024 * 10,
          env: { ...process.env, NO_COLOR: "1" },
        });
        return stdout.trim();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("ENOENT") || msg.includes("not found")) {
          throw new Error("Claude Code CLI tidak ditemukan. Install dari: https://claude.ai/code, lalu jalankan `claude login`.");
        }
        throw new Error(`Claude Code CLI error: ${msg}`);
      }
    }

    if (aiProvider === "anthropic") {
      if (!aiApiKey) throw new Error("Anthropic API key belum dikonfigurasi di Settings → PARA Hub.");
      const resp = await requestUrl({
        url: "https://api.anthropic.com/v1/messages",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": aiApiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: aiModel ?? "claude-haiku-4-5-20251001",
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      if (resp.status !== 200) throw new Error(`Anthropic error ${resp.status}`);
      return resp.json.content[0].text as string;
    }

    // OpenAI-compatible (OpenAI, Ollama, custom)
    const defaultBase = aiProvider === "ollama" ? "http://localhost:11434/v1" : "https://api.openai.com/v1";
    const baseUrl = (aiBaseUrl ?? defaultBase).replace(/\/$/, "");
    const model = aiModel ?? (aiProvider === "ollama" ? "llama3.2" : "gpt-4o-mini");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (aiApiKey) headers["Authorization"] = `Bearer ${aiApiKey}`;

    const resp = await requestUrl({
      url: `${baseUrl}/chat/completions`,
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    if (resp.status !== 200) throw new Error(`AI error ${resp.status}: ${resp.text}`);
    return resp.json.choices[0].message.content as string;
  }

  async generateMOMContent(description: string, title?: string): Promise<string> {
    const date = new Date().toISOString().split("T")[0];
    const heading = title ? `MOM — ${title}` : `MOM — ${date}`;
    const system = `Kamu adalah asisten notulen profesional. Buat Minutes of Meeting (MOM) terstruktur dalam Bahasa Indonesia berdasarkan deskripsi singkat yang diberikan pengguna. Format output HARUS persis seperti ini:

---
date: ${date}
type: mom
---

# ${heading}

**Peserta:**
[daftar peserta jika disebutkan, atau tulis "—"]

**Agenda:**
[poin-poin agenda]

**Pembahasan:**
[detail pembahasan per poin]

**Keputusan:**
[keputusan yang diambil]

**Action Items:**
- [ ] [action item] — PIC: [nama] — Deadline: [tanggal atau "—"]

Kembalikan HANYA isi MOM tanpa komentar atau penjelasan tambahan.`;
    return await this.callAI(system, `Deskripsi meeting:\n${description}`);
  }

  async rapikanMOM(file: TFile): Promise<void> {
    const hasAI = this.settings.aiProvider === "claude-code" || this.settings.aiProvider === "ollama" || !!this.settings.aiApiKey;
    if (!hasAI) { new Notice("AI belum dikonfigurasi di Settings → PARA Hub."); return; }
    new Notice("🤖 Merapikan MOM dengan AI...");
    try {
      const content = await this.app.vault.read(file);
      const system = `Kamu adalah asisten notulen profesional. Rapikan dan perbaiki Minutes of Meeting (MOM) berikut:
- Perbaiki struktur dan formatting markdown
- Pastikan semua section ada: Peserta, Agenda, Pembahasan, Keputusan, Action Items
- Action items dalam format checkbox: - [ ] [item] — PIC: [nama] — Deadline: [tanggal]
- Pertahankan semua informasi yang sudah ada
- Gunakan Bahasa Indonesia formal
- Kembalikan HANYA isi MOM yang sudah dirapikan, tanpa komentar tambahan.`;
      const result = await this.callAI(system, content);
      await this.app.vault.modify(file, result);
      new Notice("✓ MOM berhasil dirapikan!");
    } catch (e) {
      new Notice(`❌ ${e instanceof Error ? e.message : "Terjadi kesalahan"}`);
    }
  }

  async loadSettings() {
    const saved = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
    if (!this.settings.taskStatuses?.length) this.settings.taskStatuses = [...DEFAULT_STATUSES];
    if (!this.settings.teamMembers) this.settings.teamMembers = [];
    // Migrasi: tambahkan default status baru yang belum ada
    for (const s of DEFAULT_STATUSES) {
      if (!this.settings.taskStatuses.some((x) => x.id === s.id)) {
        // sisipkan sebelum "done" dan "cancelled" supaya urutan logis
        const doneIdx = this.settings.taskStatuses.findIndex((x) => x.id === "done");
        if (doneIdx >= 0) this.settings.taskStatuses.splice(doneIdx, 0, s);
        else this.settings.taskStatuses.push(s);
      }
    }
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
    this.inputEl = contentEl.createEl("input", { type: "text", placeholder: "Nama project..." });
    this.inputEl.style.cssText = "width:100%;padding:8px;margin:12px 0;font-size:16px;";
    this.inputEl.focus();
    this.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") this.submit(); });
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

  onClose() { this.contentEl.empty(); }
}

class QuickCaptureModal extends Modal {
  private plugin: PARAHubPlugin;
  private projects: PARAProject[];

  constructor(app: App, plugin: PARAHubPlugin, projects: PARAProject[]) {
    super(app);
    this.plugin = plugin;
    this.projects = projects;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "⚡ Quick Capture" });

    const textarea = contentEl.createEl("textarea", { placeholder: "Apa yang ingin kamu catat?" });
    textarea.style.cssText = "width:100%;height:72px;padding:8px;margin:8px 0;font-size:14px;resize:none;box-sizing:border-box;";
    textarea.focus();

    const row = contentEl.createDiv();
    row.style.cssText = "display:flex;gap:12px;align-items:center;margin-bottom:12px;";

    const typeLabel = row.createEl("label");
    typeLabel.style.cssText = "display:flex;align-items:center;gap:6px;font-size:0.9em;";
    typeLabel.createSpan({ text: "Tipe:" });
    const typeSelect = typeLabel.createEl("select");
    typeSelect.style.cssText = "padding:4px 6px;border-radius:4px;";
    [{ value: "task", text: "📋 Task" }, { value: "note", text: "📝 Note" }, { value: "idea", text: "💡 Idea" }]
      .forEach(({ value, text }) => typeSelect.createEl("option", { value, text }));

    const destLabel = row.createEl("label");
    destLabel.style.cssText = "display:flex;align-items:center;gap:6px;font-size:0.9em;flex:1;";
    destLabel.createSpan({ text: "Ke:" });
    const destSelect = destLabel.createEl("select");
    destSelect.style.cssText = "padding:4px 6px;border-radius:4px;flex:1;";
    destSelect.createEl("option", { value: "inbox", text: "📥 Inbox" });
    this.projects.forEach((p) => destSelect.createEl("option", { value: `project:${p.path}`, text: `📁 ${p.name}` }));

    const btn = contentEl.createEl("button", { text: "Capture  (Ctrl+Enter)" });
    btn.style.cssText = "width:100%;padding:8px;cursor:pointer;background:var(--interactive-accent);color:var(--text-on-accent);border:none;border-radius:4px;font-size:0.9em;";

    const submit = async () => {
      const text = textarea.value.trim();
      if (!text) return;
      await this.plugin.quickCapture(text, typeSelect.value, destSelect.value);
      new Notice("✓ Captured!");
      this.close();
    };

    btn.addEventListener("click", submit);
    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
    });
  }

  onClose() { this.contentEl.empty(); }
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

    const folders: { key: FolderSettingKey; name: string }[] = [
      { key: "projectsFolder", name: "Projects Folder" },
      { key: "areasFolder", name: "Areas Folder" },
      { key: "resourcesFolder", name: "Resources Folder" },
      { key: "archiveFolder", name: "Archive Folder" },
      { key: "inboxFolder", name: "Inbox Folder" },
    ];

    for (const { key, name } of folders) {
      new Setting(containerEl).setName(name).addText((text) =>
        text.setValue(this.plugin.settings[key]).onChange(async (value) => {
          this.plugin.settings[key] = value;
          await this.plugin.saveSettings();
        })
      );
    }

    // ── Task Template ──
    containerEl.createEl("h3", { text: "Task Description Template", cls: "para-hub__settings-heading" });
    containerEl.createEl("p", {
      text: "Customize template yang muncul saat membuat task baru. Kosongkan untuk gunakan default template.",
      cls: "setting-item-description",
    });

    new Setting(containerEl)
      .setName("Custom Template")
      .setDesc("Edit template sections yang perlu diisi saat create task (markdown supported)")
      .addTextArea((textarea) => {
        textarea.inputEl.style.width = "100%";
        textarea.inputEl.style.minHeight = "300px";
        textarea.inputEl.style.fontFamily = "monospace";
        textarea.inputEl.style.fontSize = "12px";
        return textarea
          .setPlaceholder("Kosongkan untuk gunakan default template...")
          .setValue(this.plugin.settings.taskDescriptionTemplate || "")
          .onChange(async (value) => {
            this.plugin.settings.taskDescriptionTemplate = value.trim() || undefined;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .addButton((btn) =>
        btn
          .setButtonText("Reset to Default")
          .onClick(async () => {
            this.plugin.settings.taskDescriptionTemplate = undefined;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    // ── AI Configuration ──
    containerEl.createEl("h3", { text: "AI", cls: "para-hub__settings-heading" });

    new Setting(containerEl)
      .setName("AI Provider")
      .setDesc("Pilih provider AI.")
      .addDropdown((dd) =>
        dd
          .addOptions({
            "claude-code": "Claude Code CLI (Pro/gratis, login browser)",
            anthropic: "Anthropic API (API key)",
            openai: "OpenAI / compatible (API key)",
            ollama: "Ollama (model lokal, gratis)",
          })
          .setValue(this.plugin.settings.aiProvider ?? "anthropic")
          .onChange(async (value) => {
            this.plugin.settings.aiProvider = value as AIProvider;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    const provider = this.plugin.settings.aiProvider ?? "anthropic";

    if (provider === "claude-code") {
      containerEl.createEl("div", {
        cls: "setting-item-description para-hub__settings-info-box",
        text: "✅ Tidak perlu API key. Cukup install Claude Code CLI sekali, lalu jalankan `claude login` di terminal untuk login dengan akun Claude Pro kamu.",
      });
      new Setting(containerEl)
        .setName("Path Claude CLI (opsional)")
        .setDesc("Kosongkan jika `claude` sudah ada di PATH. Isi path lengkap jika tidak terdeteksi, misal: /usr/local/bin/claude")
        .addText((text) =>
          text
            .setPlaceholder("claude")
            .setValue(this.plugin.settings.aiBaseUrl ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiBaseUrl = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
    }

    if (provider === "anthropic") {
      new Setting(containerEl)
        .setName("API Key")
        .setDesc("Dapatkan di console.anthropic.com")
        .addText((text) => {
          text.inputEl.type = "password";
          text.inputEl.style.width = "320px";
          return text
            .setPlaceholder("sk-ant-...")
            .setValue(this.plugin.settings.aiApiKey ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiApiKey = value.trim() || undefined;
              await this.plugin.saveSettings();
            });
        });
      new Setting(containerEl)
        .setName("Model")
        .setDesc("Default: claude-haiku-4-5-20251001")
        .addText((text) =>
          text
            .setPlaceholder("claude-haiku-4-5-20251001")
            .setValue(this.plugin.settings.aiModel ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiModel = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
    }

    if (provider === "openai") {
      new Setting(containerEl)
        .setName("API Key")
        .setDesc("Dapatkan di platform.openai.com")
        .addText((text) => {
          text.inputEl.type = "password";
          text.inputEl.style.width = "320px";
          return text
            .setPlaceholder("sk-...")
            .setValue(this.plugin.settings.aiApiKey ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiApiKey = value.trim() || undefined;
              await this.plugin.saveSettings();
            });
        });
      new Setting(containerEl)
        .setName("Model")
        .setDesc("Default: gpt-4o-mini")
        .addText((text) =>
          text
            .setPlaceholder("gpt-4o-mini")
            .setValue(this.plugin.settings.aiModel ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiModel = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
      new Setting(containerEl)
        .setName("Base URL")
        .setDesc("Default: https://api.openai.com/v1")
        .addText((text) =>
          text
            .setPlaceholder("https://api.openai.com/v1")
            .setValue(this.plugin.settings.aiBaseUrl ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiBaseUrl = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
    }

    if (provider === "ollama") {
      new Setting(containerEl)
        .setName("Model")
        .setDesc("Default: llama3.2 (harus sudah di-pull)")
        .addText((text) =>
          text
            .setPlaceholder("llama3.2")
            .setValue(this.plugin.settings.aiModel ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiModel = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
      new Setting(containerEl)
        .setName("Base URL")
        .setDesc("Default: http://localhost:11434/v1")
        .addText((text) =>
          text
            .setPlaceholder("http://localhost:11434/v1")
            .setValue(this.plugin.settings.aiBaseUrl ?? "")
            .onChange(async (value) => {
              this.plugin.settings.aiBaseUrl = value.trim() || undefined;
              await this.plugin.saveSettings();
            })
        );
    }

    // ── MCP Server ──
    containerEl.createEl("h3", { text: "MCP Server (Claude Desktop)", cls: "para-hub__settings-heading" });
    containerEl.createEl("p", {
      text: "Aktifkan MCP Server agar Claude Desktop bisa langsung membaca project, task, dan membuat MOM dari Obsidian.",
      cls: "setting-item-description",
    });

    new Setting(containerEl)
      .setName("Aktifkan MCP Server")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.mcpEnabled).onChange(async (value) => {
          this.plugin.settings.mcpEnabled = value;
          await this.plugin.saveSettings();
          if (value) this.plugin.startMCP();
          else this.plugin.stopMCP();
          this.display();
        })
      );

    new Setting(containerEl)
      .setName("Port")
      .setDesc("Default: 27123. Ubah jika port bentrok dengan aplikasi lain.")
      .addText((text) =>
        text
          .setValue(String(this.plugin.settings.mcpPort ?? 27123))
          .onChange(async (value) => {
            const port = parseInt(value);
            if (!isNaN(port) && port > 1024 && port < 65536) {
              this.plugin.settings.mcpPort = port;
              await this.plugin.saveSettings();
            }
          })
      );

    if (this.plugin.settings.mcpEnabled) {
      const port = this.plugin.settings.mcpPort ?? 27123;
      const configJson = JSON.stringify({
        mcpServers: {
          "para-hub": {
            url: `http://127.0.0.1:${port}/sse`,
          },
        },
      }, null, 2);
      const infoEl = containerEl.createDiv("para-hub__mcp-config-box");
      infoEl.createEl("p", {
        text: "Tambahkan konfigurasi berikut ke claude_desktop_config.json:",
        cls: "setting-item-description",
      });
      const pre = infoEl.createEl("pre", { cls: "para-hub__mcp-config-pre" });
      pre.createEl("code", { text: configJson });
      infoEl.createEl("p", {
        text: "📍 Lokasi file: %APPDATA%\\Claude\\claude_desktop_config.json (Windows) atau ~/Library/Application Support/Claude/claude_desktop_config.json (Mac)",
        cls: "setting-item-description",
      });
    }

    // ── Task Statuses ──
    containerEl.createEl("h3", { text: "Task Statuses", cls: "para-hub__settings-heading" });
    containerEl.createEl("p", {
      text: "Status built-in tidak bisa dihapus. Char harus unik 1 karakter (digunakan dalam format [ ] di markdown).",
      cls: "setting-item-description",
    });

    const listEl = containerEl.createDiv("para-hub__settings-status-list");
    this.renderStatusList(listEl);

    const formEl = containerEl.createDiv("para-hub__settings-add-form");
    const iconInput = formEl.createEl("input", { type: "text", placeholder: "Icon (🧪)", cls: "para-hub__settings-input" });
    iconInput.style.width = "90px";
    const labelInput = formEl.createEl("input", { type: "text", placeholder: "Label (On Testing)", cls: "para-hub__settings-input" });
    const charInput = formEl.createEl("input", { type: "text", placeholder: "Char (t)", cls: "para-hub__settings-input" });
    charInput.style.width = "70px";
    charInput.maxLength = 1;
    const addBtn = formEl.createEl("button", { text: "+ Tambah", cls: "para-hub__settings-add-btn" });

    addBtn.addEventListener("click", async () => {
      const icon = iconInput.value.trim();
      const label = labelInput.value.trim();
      const char = charInput.value.trim();
      if (!icon || !label || !char) { new Notice("Semua field wajib diisi."); return; }
      if (char.length !== 1) { new Notice("Char harus tepat 1 karakter."); return; }
      if (this.plugin.settings.taskStatuses.some((s) => s.char === char)) { new Notice(`Char '${char}' sudah digunakan.`); return; }
      const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (this.plugin.settings.taskStatuses.some((s) => s.id === id)) { new Notice("Status serupa sudah ada."); return; }
      this.plugin.settings.taskStatuses.push({ id, char, label, icon });
      await this.plugin.saveSettings();
      iconInput.value = ""; labelInput.value = ""; charInput.value = "";
      this.renderStatusList(listEl);
    });
  }

  renderStatusList(listEl: HTMLElement) {
    listEl.empty();
    for (const status of this.plugin.settings.taskStatuses) {
      const isBuiltin = (BUILTIN_STATUS_IDS as readonly string[]).includes(status.id);
      const row = listEl.createDiv("para-hub__settings-status-row");
      row.createSpan({ text: status.icon, cls: "para-hub__settings-status-icon" });
      row.createSpan({ text: status.label, cls: "para-hub__settings-status-label" });
      row.createEl("code", { text: status.char === " " ? "[ ]" : `[${status.char}]`, cls: "para-hub__settings-status-char" });
      if (isBuiltin) {
        row.createSpan({ text: "built-in", cls: "para-hub__settings-builtin-tag" });
      } else {
        const delBtn = row.createEl("button", { text: "Hapus", cls: "para-hub__settings-delete-btn" });
        delBtn.addEventListener("click", async () => {
          this.plugin.settings.taskStatuses = this.plugin.settings.taskStatuses.filter((s) => s.id !== status.id);
          await this.plugin.saveSettings();
          this.renderStatusList(listEl);
        });
      }
    }
  }
}
