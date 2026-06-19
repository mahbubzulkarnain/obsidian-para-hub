import { Modal, App } from "obsidian";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATask } from "../types";
import { getAvatarColor, getInitials, buildTaskTemplate } from "../utils";
import { EnhancedMarkdownEditor } from "./EnhancedMarkdownEditor";

type TabType = "details" | "people" | "dates" | "planning" | "relations";
type ModalMode = "create" | "edit";

interface TaskModalProps {
  plugin: PARAHubPlugin;
  project: PARAProject;
  statusId?: string;
  task?: PARATask;
  onComplete: () => void;
}

function TaskModalForm({ plugin, project, statusId, task, onComplete }: TaskModalProps) {
  const mode: ModalMode = task ? "edit" : "create";
  const [tab, setTab] = useState<TabType>("details");

  // Core
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(
    task?.description || (mode === "create" ? buildTaskTemplate(plugin.settings.taskDescriptionTemplate) : "")
  );
  const [status, setStatus] = useState(task?.status || statusId || "todo");
  const [priority, setPriority] = useState(task?.priority || "medium");

  // People
  const [assignees, setAssignees] = useState(new Set(task?.assignees ?? []));
  const [reporter, setReporter] = useState(task?.reporter || "");
  const [watchers, setWatchers] = useState(new Set(task?.watchers ?? []));

  // Dates
  const [dueDate, setDueDate] = useState(task?.dueDate || "");
  const [startDate, setStartDate] = useState(task?.startDate || "");
  const [actualStart, setActualStart] = useState(task?.actualStart || "");
  const [actualFinish, setActualFinish] = useState(task?.actualFinish || "");

  // Time
  const [timeEstimate, setTimeEstimate] = useState(task?.timeEstimate ? Math.floor(task.timeEstimate / 60) : 0);
  const [timeSpent, setTimeSpent] = useState(task?.timeSpent ? Math.floor(task.timeSpent / 60) : 0);
  const [progress, setProgress] = useState(task?.progress || 0);

  // Planning
  const [storyPoints, setStoryPoints] = useState(task?.storyPoints || 0);
  const [components, setComponents] = useState((task?.components ?? []).join(", "));
  const [labels, setLabels] = useState((task?.labels ?? []).join(", "));

  // Relations
  const [parentTask, setParentTask] = useState(task?.parentTask || "");
  const [blockedBy, setBlockedBy] = useState(task?.blockedBy || "");
  const [blocks, setBlocks] = useState((task?.blocks ?? []).join(", "));
  const [epicLink, setEpicLink] = useState(task?.epicLink || "");

  const [loading, setLoading] = useState(false);

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;
  const allTasks = (plugin.app.workspace as any).currentProject?.tasks ?? [];

  const toggleAssignee = (id: string) => {
    const next = new Set(assignees);
    next.has(id) ? next.delete(id) : next.add(id);
    setAssignees(next);
  };

  const toggleWatcher = (id: string) => {
    const next = new Set(watchers);
    next.has(id) ? next.delete(id) : next.add(id);
    setWatchers(next);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      alert("Title diperlukan");
      return;
    }

    setLoading(true);
    try {
      if (mode === "create") {
        const taskData = {
          description: description || undefined,
          priority,
          assignees: assignees.size ? [...assignees] : undefined,
          dueDate: dueDate || undefined,
          startDate: startDate || undefined,
          storyPoints: storyPoints || undefined,
          timeEstimate: timeEstimate ? timeEstimate * 60 : undefined,
          labels: labels ? labels.split(",").map(s => s.trim()).filter(Boolean) : undefined,
          components: components ? components.split(",").map(s => s.trim()).filter(Boolean) : undefined,
        };
        await plugin.createTask(project.path, title, status, taskData);
      } else if (task) {
        if (task.title !== title) await plugin.updateTaskField(task, "title", title);
        if ((task.description || "") !== description) await plugin.updateTaskField(task, "description", description || undefined);
        if (task.status !== status) await plugin.updateTaskStatus(task, status);
        if ((task.priority || "medium") !== priority) await plugin.updateTaskField(task, "priority", priority);

        if (JSON.stringify(task.assignees ?? []) !== JSON.stringify([...assignees]))
          await plugin.setTaskAssignees(task, [...assignees]);
        if ((task.reporter || "") !== reporter) await plugin.updateTaskField(task, "reporter", reporter || undefined);
        if (JSON.stringify(task.watchers ?? []) !== JSON.stringify([...watchers]))
          await plugin.updateTaskField(task, "watchers", watchers.size ? [...watchers] : undefined);

        if ((task.dueDate || "") !== dueDate) await plugin.setTaskDueDate(task, dueDate || undefined);
        if ((task.startDate || "") !== startDate) await plugin.updateTaskField(task, "startDate", startDate || undefined);
        if ((task.actualStart || "") !== actualStart) await plugin.updateTaskField(task, "actualStart", actualStart || undefined);
        if ((task.actualFinish || "") !== actualFinish) await plugin.updateTaskField(task, "actualFinish", actualFinish || undefined);

        const newTimeEst = timeEstimate * 60;
        const newTimeSpent = timeSpent * 60;
        if ((task.timeEstimate || 0) !== newTimeEst) await plugin.updateTaskField(task, "timeEstimate", newTimeEst || undefined);
        if ((task.timeSpent || 0) !== newTimeSpent) await plugin.updateTaskField(task, "timeSpent", newTimeSpent || undefined);
        if ((task.progress || 0) !== progress) await plugin.updateTaskField(task, "progress", progress || undefined);

        if ((task.storyPoints || 0) !== storyPoints) await plugin.updateTaskField(task, "storyPoints", storyPoints || undefined);

        const newComponents = components ? components.split(",").map(s => s.trim()).filter(Boolean) : [];
        if (JSON.stringify(task.components ?? []) !== JSON.stringify(newComponents))
          await plugin.updateTaskField(task, "components", newComponents.length ? newComponents : undefined);

        const newLabels = labels ? labels.split(",").map(s => s.trim()).filter(Boolean) : [];
        if (JSON.stringify(task.labels ?? []) !== JSON.stringify(newLabels))
          await plugin.updateTaskField(task, "labels", newLabels.length ? newLabels : undefined);

        if ((task.parentTask || "") !== parentTask) await plugin.updateTaskField(task, "parentTask", parentTask || undefined);
        if ((task.blockedBy || "") !== blockedBy) {
          if (blockedBy) await plugin.setTaskBlocker(task, blockedBy);
          else if (task.blockedBy) await plugin.clearTaskBlocker(task);
        }

        const newBlocks = blocks ? blocks.split(",").map(s => s.trim()).filter(Boolean) : [];
        if (JSON.stringify(task.blocks ?? []) !== JSON.stringify(newBlocks))
          await plugin.updateTaskField(task, "blocks", newBlocks.length ? newBlocks : undefined);

        if ((task.epicLink || "") !== epicLink) await plugin.updateTaskField(task, "epicLink", epicLink || undefined);
      }
      onComplete();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="para-hub__task-modal">
      {/* Header */}
      <div className="para-hub__task-modal-header">
        <h2>{mode === "create" ? "➕ New Task" : "✏️ Edit Task"}</h2>
      </div>

      {/* Tabs */}
      <div className="para-hub__task-modal-tabs">
        {(["details", "people", "dates", "planning", "relations"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`para-hub__task-modal-tab ${tab === t ? "para-hub__task-modal-tab--active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t === "details" && "📋"}
            {t === "people" && "👥"}
            {t === "dates" && "📅"}
            {t === "planning" && "📊"}
            {t === "relations" && "🔗"}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="para-hub__task-modal-content">
        {/* Details */}
        {tab === "details" && (
          <>
            <div className="para-hub__task-modal-field">
              <label>Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="para-hub__task-modal-input"
                placeholder="Task title..."
                disabled={loading}
              />
            </div>

            <div className="para-hub__task-modal-field">
              <label>Description (Markdown)</label>
              <EnhancedMarkdownEditor
                value={description}
                onChange={setDescription}
                placeholder="Add detailed description with markdown support..."
                disabled={loading}
                height={350}
              />
            </div>

            <div className="para-hub__task-modal-row">
              <div className="para-hub__task-modal-field">
                <label>Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="para-hub__task-modal-select" disabled={loading}>
                  {statuses.map((s) => (
                    <option key={s.id} value={s.id}>{s.icon} {s.label}</option>
                  ))}
                </select>
              </div>

              <div className="para-hub__task-modal-field">
                <label>Priority</label>
                <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="para-hub__task-modal-select" disabled={loading}>
                  <option value="low">🟢 Low</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="high">🔴 High</option>
                  <option value="urgent">🔥 Urgent</option>
                </select>
              </div>
            </div>
          </>
        )}

        {/* People */}
        {tab === "people" && (
          <>
            <div className="para-hub__task-modal-field">
              <label>Assignees</label>
              <div className="para-hub__task-modal-checkbox-group">
                {members.map((m) => (
                  <label key={m.id} className="para-hub__task-modal-checkbox">
                    <input
                      type="checkbox"
                      checked={assignees.has(m.id)}
                      onChange={() => toggleAssignee(m.id)}
                      disabled={loading}
                    />
                    <span className="para-hub__avatar para-hub__avatar--sm" style={{ background: getAvatarColor(m.id) }}>
                      {m.avatar || getInitials(m.name)}
                    </span>
                    <span>{m.name}</span>
                  </label>
                ))}
              </div>
            </div>

            {mode === "edit" && (
              <>
                <div className="para-hub__task-modal-field">
                  <label>Reporter</label>
                  <select value={reporter} onChange={(e) => setReporter(e.target.value)} className="para-hub__task-modal-select" disabled={loading}>
                    <option value="">None</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>

                <div className="para-hub__task-modal-field">
                  <label>Watchers</label>
                  <div className="para-hub__task-modal-checkbox-group">
                    {members.map((m) => (
                      <label key={m.id} className="para-hub__task-modal-checkbox">
                        <input
                          type="checkbox"
                          checked={watchers.has(m.id)}
                          onChange={() => toggleWatcher(m.id)}
                          disabled={loading}
                        />
                        <span className="para-hub__avatar para-hub__avatar--sm" style={{ background: getAvatarColor(m.id) }}>
                          {m.avatar || getInitials(m.name)}
                        </span>
                        <span>{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* Dates */}
        {tab === "dates" && (
          <>
            <div className="para-hub__task-modal-row">
              <div className="para-hub__task-modal-field">
                <label>Due Date</label>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="para-hub__task-modal-input" disabled={loading} />
              </div>

              <div className="para-hub__task-modal-field">
                <label>Start Date</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="para-hub__task-modal-input" disabled={loading} />
              </div>
            </div>

            <div className="para-hub__task-modal-row">
              <div className="para-hub__task-modal-field">
                <label>Actual Start</label>
                <input type="date" value={actualStart} onChange={(e) => setActualStart(e.target.value)} className="para-hub__task-modal-input" disabled={loading} />
              </div>

              <div className="para-hub__task-modal-field">
                <label>Actual Finish</label>
                <input type="date" value={actualFinish} onChange={(e) => setActualFinish(e.target.value)} className="para-hub__task-modal-input" disabled={loading} />
              </div>
            </div>

            <div className="para-hub__task-modal-row">
              <div className="para-hub__task-modal-field">
                <label>Time Estimate (hours)</label>
                <input type="number" value={timeEstimate} onChange={(e) => setTimeEstimate(parseInt(e.target.value) || 0)} className="para-hub__task-modal-input" min="0" disabled={loading} />
              </div>

              <div className="para-hub__task-modal-field">
                <label>Time Spent (hours)</label>
                <input type="number" value={timeSpent} onChange={(e) => setTimeSpent(parseInt(e.target.value) || 0)} className="para-hub__task-modal-input" min="0" disabled={loading} />
              </div>
            </div>
          </>
        )}

        {/* Planning */}
        {tab === "planning" && (
          <>
            <div className="para-hub__task-modal-row">
              <div className="para-hub__task-modal-field">
                <label>Story Points</label>
                <input type="number" value={storyPoints} onChange={(e) => setStoryPoints(parseInt(e.target.value) || 0)} className="para-hub__task-modal-input" disabled={loading} />
              </div>

              <div className="para-hub__task-modal-field">
                <label>Progress (%)</label>
                <div className="para-hub__task-modal-progress">
                  <input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(parseInt(e.target.value))} disabled={loading} />
                  <span>{progress}%</span>
                </div>
              </div>
            </div>

            <div className="para-hub__task-modal-field">
              <label>Components (comma-separated)</label>
              <input type="text" value={components} onChange={(e) => setComponents(e.target.value)} className="para-hub__task-modal-input" placeholder="backend, api, ui" disabled={loading} />
            </div>

            <div className="para-hub__task-modal-field">
              <label>Labels (comma-separated)</label>
              <input type="text" value={labels} onChange={(e) => setLabels(e.target.value)} className="para-hub__task-modal-input" placeholder="bug, urgent, feature" disabled={loading} />
            </div>
          </>
        )}

        {/* Relations */}
        {tab === "relations" && (
          <>
            <div className="para-hub__task-modal-field">
              <label>Parent Task</label>
              <select value={parentTask} onChange={(e) => setParentTask(e.target.value)} className="para-hub__task-modal-select" disabled={loading}>
                <option value="">None</option>
                {allTasks.filter((t: any) => t.id !== task?.id).map((t: any) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div className="para-hub__task-modal-field">
              <label>Blocked By</label>
              <select value={blockedBy} onChange={(e) => setBlockedBy(e.target.value)} className="para-hub__task-modal-select" disabled={loading}>
                <option value="">None</option>
                {allTasks.filter((t: any) => t.id !== task?.id).map((t: any) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div className="para-hub__task-modal-field">
              <label>Blocks (comma-separated task titles)</label>
              <input type="text" value={blocks} onChange={(e) => setBlocks(e.target.value)} className="para-hub__task-modal-input" disabled={loading} />
            </div>

            <div className="para-hub__task-modal-field">
              <label>Epic Link</label>
              <select value={epicLink} onChange={(e) => setEpicLink(e.target.value)} className="para-hub__task-modal-select" disabled={loading}>
                <option value="">None</option>
                {allTasks.filter((t: any) => t.id !== task?.id).map((t: any) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* Actions */}
      <div className="para-hub__task-modal-actions">
        <button
          type="button"
          className="para-hub__task-modal-save"
          onClick={handleSave}
          disabled={loading || !title.trim()}
        >
          {loading ? "⏳ Saving..." : mode === "create" ? "✨ Create Task" : "💾 Save Changes"}
        </button>
      </div>
    </div>
  );
}

export class TaskModal extends Modal {
  constructor(
    app: App,
    private plugin: PARAHubPlugin,
    private project: PARAProject,
    private statusId?: string,
    private task?: PARATask,
    private onComplete?: () => void,
  ) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("para-hub__modal");
    contentEl.addClass("para-hub__task-modal-container");

    const container = contentEl.createDiv();
    const root = createRoot(container);
    root.render(
      <TaskModalForm
        plugin={this.plugin}
        project={this.project}
        statusId={this.statusId}
        task={this.task}
        onComplete={() => {
          this.onComplete?.();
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
