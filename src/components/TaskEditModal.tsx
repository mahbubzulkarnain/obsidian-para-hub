import { Modal, App } from "obsidian";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATask, PARATaskStatus, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";

interface TaskEditModalProps {
  task: PARATask;
  plugin: PARAHubPlugin;
  project: PARAProject;
  onSave: () => void;
}

function TaskEditForm({ task, plugin, project, onSave }: TaskEditModalProps) {
  const [title, setTitle] = useState(task.title);
  const [status, setStatus] = useState(task.status);
  const [dueDate, setDueDate] = useState(task.dueDate || "");
  const [assignees, setAssignees] = useState(new Set(task.assignees ?? []));
  const [blockedBy, setBlockedBy] = useState(task.blockedBy || "");

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;

  const otherTasks = (plugin.app.workspace as any).currentProject?.tasks?.filter((t: PARATask) => t.id !== task.id) ?? [];

  const toggleAssignee = (id: string) => {
    const next = new Set(assignees);
    next.has(id) ? next.delete(id) : next.add(id);
    setAssignees(next);
  };

  const handleSave = async () => {
    if (task.title !== title) {
      const file = plugin.app.vault.getAbstractFileByPath(task.filePath);
      if (file && file instanceof (plugin.app.vault.constructor as any).TFile) {
        const content = await plugin.app.vault.read(file as any);
        const updated = (content as any).replace(/^title: ".+"$/m, `title: "${title}"`);
        await plugin.app.vault.modify(file as any, updated);
      }
    }
    if (task.status !== status) await plugin.updateTaskStatus(task, status);
    if ((task.dueDate || "") !== dueDate) await plugin.setTaskDueDate(task, dueDate || undefined);
    if (JSON.stringify(task.assignees ?? []) !== JSON.stringify([...assignees])) {
      await plugin.setTaskAssignees(task, [...assignees]);
    }
    if ((task.blockedBy || "") !== blockedBy) {
      if (blockedBy) await plugin.setTaskBlocker(task, blockedBy);
      else if (task.blockedBy) await plugin.clearTaskBlocker(task);
    }
    onSave();
  };

  return (
    <div className="para-hub__task-edit-form">
      <div className="para-hub__task-edit-field">
        <label>Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="para-hub__task-edit-input"
        />
      </div>

      <div className="para-hub__task-edit-field">
        <label>Status</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="para-hub__task-edit-select">
          {statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.icon} {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="para-hub__task-edit-field">
        <label>Due Date</label>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="para-hub__task-edit-input"
        />
      </div>

      <div className="para-hub__task-edit-field">
        <label>Assignees</label>
        <div className="para-hub__task-edit-checkbox-group">
          {members.map((m) => (
            <label key={m.id} className="para-hub__task-edit-checkbox">
              <input
                type="checkbox"
                checked={assignees.has(m.id)}
                onChange={() => toggleAssignee(m.id)}
              />
              <span
                className="para-hub__avatar para-hub__avatar--sm"
                style={{ background: getAvatarColor(m.id) }}
              >
                {m.avatar || getInitials(m.name)}
              </span>
              <span>{m.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="para-hub__task-edit-field">
        <label>Blocked By</label>
        <select value={blockedBy} onChange={(e) => setBlockedBy(e.target.value)} className="para-hub__task-edit-select">
          <option value="">None</option>
          {otherTasks.map((t: PARATask) => (
            <option key={t.id} value={t.title}>
              {t.title}
            </option>
          ))}
        </select>
      </div>

      <div className="para-hub__task-edit-actions">
        <button type="button" className="para-hub__task-edit-save" onClick={handleSave}>
          Save
        </button>
      </div>
    </div>
  );
}

export class TaskEditModal extends Modal {
  constructor(
    app: App,
    private task: PARATask,
    private plugin: PARAHubPlugin,
    private project: PARAProject,
    private onSave: () => void,
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("para-hub__modal");

    const container = contentEl.createDiv("para-hub__task-edit-modal");
    const root = createRoot(container);
    root.render(
      <TaskEditForm
        task={this.task}
        plugin={this.plugin}
        project={this.project}
        onSave={() => {
          this.onSave();
          this.close();
        }}
      />,
    );
  }

  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
}
