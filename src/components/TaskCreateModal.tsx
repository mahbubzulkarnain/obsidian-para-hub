import { Modal, App } from "obsidian";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATaskStatus, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";

interface TaskCreateModalProps {
  plugin: PARAHubPlugin;
  project: PARAProject;
  statusId?: string;
  onTasksCreated: () => void;
}

interface TaskForm {
  title: string;
  status: string;
  dueDate: string;
  assignees: Set<string>;
}

const INITIAL_FORM: TaskForm = {
  title: "",
  status: "todo",
  dueDate: "",
  assignees: new Set(),
};

function TaskCreateForm({ plugin, project, statusId, onTasksCreated }: TaskCreateModalProps) {
  const [form, setForm] = useState<TaskForm>({
    ...INITIAL_FORM,
    status: statusId || "todo",
  });
  const [taskList, setTaskList] = useState<TaskForm[]>([]);
  const [loading, setLoading] = useState(false);

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;

  const toggleAssignee = (id: string) => {
    const next = new Set(form.assignees);
    next.has(id) ? next.delete(id) : next.add(id);
    setForm({ ...form, assignees: next });
  };

  const addToList = () => {
    if (!form.title.trim()) return;
    setTaskList([...taskList, { ...form }]);
    setForm({ ...INITIAL_FORM, status: form.status });
  };

  const removeFromList = (index: number) => {
    setTaskList(taskList.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    const tasksToCreate = [...taskList];
    if (form.title.trim()) tasksToCreate.push({ ...form });
    if (tasksToCreate.length === 0) return;

    setLoading(true);
    try {
      for (const task of tasksToCreate) {
        const fileName = `${task.title.substring(0, 50).replace(/[\\/:*?"<>|]/g, "-").trim()}-${Date.now()}.md`;
        const filePath = `${project.path}/Tasks/${fileName}`;

        await plugin.app.vault.createFolder(`${project.path}/Tasks`).catch(() => {});

        const dueDateLine = task.dueDate ? `dueDate: ${task.dueDate}\n` : "";
        const assigneesLine = task.assignees.size ? `assignees: ${[...task.assignees].join(", ")}\n` : "";
        const content = `---\ntitle: "${task.title}"\nstatus: ${task.status}\ncreated: ${new Date().toISOString().split("T")[0]}\n${dueDateLine}${assigneesLine}---\n\n`;

        await plugin.app.vault.create(filePath, content);
      }
      onTasksCreated();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="para-hub__task-create-form">
      {/* Input section */}
      <div className="para-hub__task-create-input-section">
        <div className="para-hub__task-create-field">
          <label>Task Title</label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && form.title.trim()) addToList();
            }}
            className="para-hub__task-create-input"
            placeholder="Tambah task baru..."
            disabled={loading}
          />
        </div>

        <div className="para-hub__task-create-row">
          <div className="para-hub__task-create-field">
            <label>Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="para-hub__task-create-select"
              disabled={loading}
            >
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="para-hub__task-create-field">
            <label>Due Date</label>
            <input
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className="para-hub__task-create-input"
              disabled={loading}
            />
          </div>
        </div>

        <div className="para-hub__task-create-field">
          <label>Assignees</label>
          {members.length === 0 ? (
            <div className="para-hub__task-create-empty-hint">Tidak ada anggota tim. Tambah di tab People.</div>
          ) : (
            <div className="para-hub__task-create-checkbox-group">
              {members.map((m) => (
                <label key={m.id} className="para-hub__task-create-checkbox">
                  <input
                    type="checkbox"
                    checked={form.assignees.has(m.id)}
                    onChange={() => toggleAssignee(m.id)}
                    disabled={loading}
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
          )}
        </div>

        <button
          type="button"
          className="para-hub__task-create-add-btn"
          onClick={addToList}
          disabled={!form.title.trim() || loading}
        >
          + Tambah ke daftar
        </button>
      </div>

      {/* Task list section */}
      {taskList.length > 0 && (
        <div className="para-hub__task-create-list-section">
          <h3>Tasks yang akan dibuat ({taskList.length})</h3>
          <ul className="para-hub__task-create-list">
            {taskList.map((task, idx) => (
              <li key={idx} className="para-hub__task-create-item">
                <div className="para-hub__task-create-item-content">
                  <div className="para-hub__task-create-item-title">{task.title}</div>
                  <div className="para-hub__task-create-item-meta">
                    <span>{task.status}</span>
                    {task.dueDate && <span>📅 {task.dueDate}</span>}
                    {task.assignees.size > 0 && (
                      <span className="para-hub__task-create-item-assignees">
                        👥 {task.assignees.size}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="para-hub__task-create-item-remove"
                  onClick={() => removeFromList(idx)}
                  disabled={loading}
                  title="Hapus dari daftar"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action buttons */}
      <div className="para-hub__task-create-actions">
        <button
          type="button"
          className="para-hub__task-create-save"
          onClick={handleSave}
          disabled={taskList.length === 0 || loading}
        >
          {loading ? "⏳ Creating..." : `Create ${taskList.length} Task${taskList.length !== 1 ? "s" : ""}`}
        </button>
      </div>
    </div>
  );
}

export class TaskCreateModal extends Modal {
  constructor(
    app: App,
    private plugin: PARAHubPlugin,
    private project: PARAProject,
    private statusId: string | undefined,
    private onTasksCreated: () => void,
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("para-hub__modal");

    const container = contentEl.createDiv("para-hub__task-create-modal");
    const root = createRoot(container);
    root.render(
      <TaskCreateForm
        plugin={this.plugin}
        project={this.project}
        statusId={this.statusId}
        onTasksCreated={() => {
          this.onTasksCreated();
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
