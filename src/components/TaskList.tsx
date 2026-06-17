import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATask, PARATaskStatus, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";

interface TaskListProps {
  readonly plugin: PARAHubPlugin;
  readonly project: PARAProject;
}

// ─── Avatar ──────────────────────────────────────────────────────────────────

function Avatar({ member, size = "sm" }: { member: TeamMember; size?: "sm" | "md" }) {
  return (
    <span
      className={`para-hub__avatar para-hub__avatar--${size}`}
      style={{ background: getAvatarColor(member.id) }}
      title={`${member.name}${member.role ? ` · ${member.role}` : ""}`}
    >
      {member.avatar || getInitials(member.name)}
    </span>
  );
}

// ─── Status Dropdown ─────────────────────────────────────────────────────────

interface StatusDropdownProps {
  readonly task: PARATask;
  readonly statuses: PARATaskStatus[];
  readonly onSelect: (statusId: string) => void;
  readonly onClose: () => void;
}

function StatusDropdown({ task, statuses, onSelect, onClose }: StatusDropdownProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div className="para-hub__status-dropdown" ref={ref}>
      {statuses.map((s) => (
        <button key={s.id} type="button"
          className={`para-hub__status-option${task.status === s.id ? " para-hub__status-option--active" : ""}`}
          onClick={() => onSelect(s.id)}
        >
          <span className="para-hub__status-option-icon">{s.icon}</span>
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Blocker Picker ──────────────────────────────────────────────────────────

interface BlockerPickerProps {
  readonly candidates: PARATask[];
  readonly statusMap: Map<string, PARATaskStatus>;
  readonly onSelect: (blockerText: string) => void;
  readonly onClose: () => void;
}

function BlockerPicker({ candidates, statusMap, onSelect, onClose }: BlockerPickerProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);
  return (
    <div className="para-hub__blocker-picker" ref={ref}>
      <div className="para-hub__blocker-picker-header">Pilih task yang memblokir:</div>
      {candidates.length === 0 ? (
        <div className="para-hub__blocker-picker-empty">Tidak ada task lain.</div>
      ) : candidates.map((t) => (
        <button key={t.id} type="button" className="para-hub__blocker-option" onClick={() => onSelect(t.title)}>
          <span className="para-hub__blocker-option-icon">{statusMap.get(t.status)?.icon ?? "○"}</span>
          <span className="para-hub__blocker-option-text">{t.title}</span>
        </button>
      ))}
    </div>
  );
}

// ─── Assignee Picker ─────────────────────────────────────────────────────────

interface AssigneePickerProps {
  readonly task: PARATask;
  readonly members: TeamMember[];
  readonly onSave: (ids: string[]) => void;
  readonly onClose: () => void;
}

function AssigneePicker({ task, members, onSave, onClose }: AssigneePickerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(new Set(task.assignees ?? []));

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onClose]);

  const toggle = (id: string) =>
    setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  return (
    <div className="para-hub__assignee-picker" ref={ref}>
      <div className="para-hub__assignee-picker-header">Assign ke:</div>
      {members.length === 0 ? (
        <div className="para-hub__assignee-picker-empty">Belum ada anggota tim.<br />Tambah di tab People.</div>
      ) : (
        <>
          {members.map((m) => (
            <label key={m.id} className="para-hub__assignee-option">
              <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} />
              <Avatar member={m} size="sm" />
              <span className="para-hub__assignee-option-name">{m.name}</span>
              {m.role && <span className="para-hub__assignee-option-role">{m.role}</span>}
            </label>
          ))}
          <button type="button" className="para-hub__assignee-save-btn" onClick={() => onSave([...selected])}>
            Simpan
          </button>
        </>
      )}
    </div>
  );
}

// ─── Task List ───────────────────────────────────────────────────────────────

const TERMINAL_STATUS_IDS = ["done", "cancelled"];

export function TaskList({ plugin, project }: TaskListProps) {
  const [tasks, setTasks] = useState<PARATask[]>([]);
  const [newTaskText, setNewTaskText] = useState("");
  const [loading, setLoading] = useState(true);
  const [openStatusDropdown, setOpenStatusDropdown] = useState<string | null>(null);
  const [openBlockerPicker, setOpenBlockerPicker] = useState<string | null>(null);
  const [openAssigneePicker, setOpenAssigneePicker] = useState<string | null>(null);
  const [momMode, setMomMode] = useState<null | "normal" | "ai">(null);
  const [momTitle, setMomTitle] = useState("");
  const [momDesc, setMomDesc] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const momTitleRef = useRef<HTMLInputElement>(null);
  const momDescRef = useRef<HTMLTextAreaElement>(null);
  const hasAI = !!plugin.settings.aiApiKey;

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;

  const statusMap = useMemo(() => new Map(statuses.map((s) => [s.id, s])), [statuses]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const closeAll = () => { setOpenStatusDropdown(null); setOpenBlockerPicker(null); setOpenAssigneePicker(null); };

  const refresh = useCallback(async () => {
    setLoading(true);
    setTasks(await plugin.loadTasks(project.path));
    setLoading(false);
  }, [plugin, project.path]);

  useEffect(() => {
    refresh();
    const handleDelete = (file: any) => {
      if (file.extension === "md" && file.path.includes("/Tasks/")) {
        refresh();
      }
    };
    plugin.app.vault.on("delete", handleDelete);
    return () => plugin.app.vault.off("delete", handleDelete);
  }, [refresh, plugin.app.vault]);

  const addTask = async () => {
    const text = newTaskText.trim();
    if (!text) return;
    setNewTaskText("");
    await plugin.createTask(project.path, text);
    await refresh();
  };

  const changeStatus = async (task: PARATask, statusId: string) => {
    closeAll();
    await plugin.updateTaskStatus(task, statusId);
    await refresh();
  };

  const setBlocker = async (task: PARATask, blockerText: string) => {
    closeAll();
    await plugin.setTaskBlocker(task, blockerText);
    await refresh();
  };

  const clearBlocker = async (task: PARATask) => {
    await plugin.clearTaskBlocker(task);
    await refresh();
  };

  const saveAssignees = async (task: PARATask, ids: string[]) => {
    closeAll();
    await plugin.setTaskAssignees(task, ids);
    await refresh();
  };

  const saveDueDate = async (task: PARATask, dueDate: string | undefined) => {
    await plugin.setTaskDueDate(task, dueDate);
    await refresh();
  };

  const removeTask = async (task: PARATask) => {
    await plugin.deleteTask(task);
    await refresh();
  };

  const openMomNormal = () => {
    setMomMode("normal");
    setMomTitle("");
    setTimeout(() => momTitleRef.current?.focus(), 0);
  };

  const openMomAI = () => {
    setMomMode("ai");
    setMomTitle("");
    setMomDesc("");
    setTimeout(() => momDescRef.current?.focus(), 0);
  };

  const cancelMom = () => { setMomMode(null); setMomTitle(""); setMomDesc(""); };

  const submitMomNormal = async () => {
    cancelMom();
    await plugin.createMOM(project.path, momTitle.trim() || undefined);
  };

  const submitMomAI = async () => {
    const desc = momDesc.trim();
    if (!desc) return;
    const title = momTitle.trim() || undefined;
    cancelMom();
    setAiLoading(true);
    try {
      const content = await plugin.generateMOMContent(desc, title);
      const date = new Date().toISOString().split("T")[0];
      const safeName = title ? title.replace(/[\\/:*?"<>|]/g, "-") : "Meeting";
      const filePath = `${project.path}/MOM/${date} ${safeName}.md`;
      await plugin.app.vault.createFolder(`${project.path}/MOM`).catch(() => {});
      const existing = plugin.app.vault.getAbstractFileByPath(filePath);
      if (!existing) {
        const contentWithLinks = await plugin.extractAndCreateTasksFromMOM(project.path, content);
        await plugin.app.vault.create(filePath, contentWithLinks);
      }
      await plugin.openFile(filePath);
    } catch (e) {
      // Notice sudah ditangani di callAI
    } finally {
      setAiLoading(false);
    }
  };

  const active = tasks.filter((t) => !TERMINAL_STATUS_IDS.includes(t.status)).length;
  const blocked = tasks.filter((t) => t.blockedBy).length;

  const renderBody = () => {
    if (loading) return <div className="para-hub__empty">Memuat tasks...</div>;
    if (tasks.length === 0) return <div className="para-hub__empty">Belum ada task. Tambahkan di atas.</div>;

    return (
      <ul className="para-hub__tasks">
        {tasks.map((task) => {
          const statusDef = statusMap.get(task.status) ?? statuses[0];
          const blockerCandidates = tasks.filter((t) => t.id !== task.id && !TERMINAL_STATUS_IDS.includes(t.status));
          const blockerResolved = task.blockedBy
            ? tasks.some((t) => t.title === task.blockedBy && TERMINAL_STATUS_IDS.includes(t.status))
            : false;
          const taskAssignees = (task.assignees ?? []).map((id) => memberMap.get(id)).filter(Boolean) as TeamMember[];

          return (
            <li key={task.id} className={[
              "para-hub__task",
              `para-hub__task--${task.status}`,
              task.blockedBy ? "para-hub__task--blocked" : "",
            ].filter(Boolean).join(" ")}>

              {/* Status */}
              <div className="para-hub__status-wrapper">
                <button type="button" className="para-hub__task-status-btn"
                  onClick={() => { closeAll(); setOpenStatusDropdown(openStatusDropdown === task.id ? null : task.id); }}
                  title={statusDef.label}
                >
                  {statusDef.icon}
                </button>
                {openStatusDropdown === task.id && (
                  <StatusDropdown task={task} statuses={statuses}
                    onSelect={(s) => changeStatus(task, s)} onClose={() => setOpenStatusDropdown(null)} />
                )}
              </div>

              {/* Body */}
              <div className="para-hub__task-body">
                <div className="para-hub__task-text-row">
                  <span className="para-hub__task-text">{task.title}</span>
                  {/* Assignee avatars */}
                  {taskAssignees.length > 0 && (
                    <div className="para-hub__task-assignees">
                      {taskAssignees.slice(0, 3).map((m) => <Avatar key={m.id} member={m} size="sm" />)}
                      {taskAssignees.length > 3 && (
                        <span className="para-hub__avatar para-hub__avatar--sm para-hub__avatar--more">
                          +{taskAssignees.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {task.blockedBy && (
                  <div className={`para-hub__blocker-chip${blockerResolved ? " para-hub__blocker-chip--resolved" : ""}`}>
                    <span className="para-hub__blocker-chip-arrow">⬅</span>
                    <span className="para-hub__blocker-chip-text">
                      {task.blockedBy}
                      {blockerResolved && <span className="para-hub__blocker-chip-resolved-tag"> ✓ selesai</span>}
                    </span>
                    <button type="button" className="para-hub__blocker-chip-clear" onClick={() => clearBlocker(task)}>×</button>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="para-hub__task-actions">
                {/* Due date */}
                {task.dueDate ? (
                  <div className="para-hub__due-chip-wrap">
                    <span className="para-hub__due-chip" title="Due date">📅 {task.dueDate}</span>
                    <button type="button" className="para-hub__due-chip-clear"
                      onClick={() => saveDueDate(task, undefined)} title="Hapus due date">×</button>
                  </div>
                ) : (
                  <input
                    type="date"
                    className="para-hub__due-input"
                    title="Set due date"
                    value=""
                    onChange={(e) => { if (e.target.value) saveDueDate(task, e.target.value); }}
                  />
                )}

                {/* Assignee button */}
                <div className="para-hub__blocker-wrapper">
                  <button type="button"
                    className={`para-hub__task-action-btn${(task.assignees?.length ?? 0) > 0 ? " para-hub__task-action-btn--active" : ""}`}
                    onClick={() => { closeAll(); setOpenAssigneePicker(openAssigneePicker === task.id ? null : task.id); }}
                    title="Assign ke anggota"
                  >👤</button>
                  {openAssigneePicker === task.id && (
                    <AssigneePicker task={task} members={members}
                      onSave={(ids) => saveAssignees(task, ids)} onClose={() => setOpenAssigneePicker(null)} />
                  )}
                </div>

                {/* Blocker button */}
                <div className="para-hub__blocker-wrapper">
                  <button type="button"
                    className={`para-hub__task-action-btn${task.blockedBy ? " para-hub__task-action-btn--active" : ""}`}
                    onClick={() => { closeAll(); setOpenBlockerPicker(openBlockerPicker === task.id ? null : task.id); }}
                    title="Tandai sebagai blocked by..."
                  >⊙</button>
                  {openBlockerPicker === task.id && (
                    <BlockerPicker candidates={blockerCandidates} statusMap={statusMap}
                      onSelect={(bt) => setBlocker(task, bt)} onClose={() => setOpenBlockerPicker(null)} />
                  )}
                </div>

                {/* Delete */}
                <button type="button" className="para-hub__task-delete-btn" onClick={() => removeTask(task)} title="Hapus task">×</button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="para-hub__task-list">
      <div className="para-hub__task-header">
        <h2 className="para-hub__task-title">{project.name}</h2>
        {tasks.length > 0 && (
          <span className="para-hub__task-count">
            {active} aktif · {tasks.length} total
            {blocked > 0 && <span className="para-hub__task-count-blocked"> · {blocked} blocked</span>}
          </span>
        )}
        <div className="para-hub__mom-btns">
          <button type="button" className="para-hub__mom-btn" onClick={openMomNormal} title="Buat MOM dengan template">
            📝 MOM
          </button>
          {hasAI && (
            <button type="button" className="para-hub__mom-btn para-hub__mom-btn--ai" onClick={openMomAI} title="Generate MOM dengan AI">
              🤖 AI MOM
            </button>
          )}
        </div>
      </div>

      {/* Normal MOM form */}
      {momMode === "normal" && (
        <div className="para-hub__mom-input-row">
          <span className="para-hub__mom-input-label">📝</span>
          <input
            ref={momTitleRef}
            className="para-hub__mom-input"
            type="text"
            placeholder="Judul meeting (opsional, Enter untuk skip)"
            value={momTitle}
            onChange={(e) => setMomTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submitMomNormal(); if (e.key === "Escape") cancelMom(); }}
          />
          <button type="button" className="para-hub__mom-input-confirm" onClick={submitMomNormal}>Buat</button>
          <button type="button" className="para-hub__mom-input-cancel" onClick={cancelMom}>✕</button>
        </div>
      )}

      {/* AI MOM form */}
      {momMode === "ai" && (
        <div className="para-hub__mom-ai-form">
          <div className="para-hub__mom-ai-form-header">
            <span>🤖 Generate MOM dengan AI</span>
            <button type="button" className="para-hub__mom-input-cancel" onClick={cancelMom}>✕</button>
          </div>
          <input
            ref={momTitleRef}
            className="para-hub__mom-input para-hub__mom-ai-title"
            type="text"
            placeholder="Judul meeting (opsional)"
            value={momTitle}
            onChange={(e) => setMomTitle(e.target.value)}
          />
          <textarea
            ref={momDescRef}
            className="para-hub__mom-ai-desc"
            placeholder="Deskripsikan meeting: peserta, agenda, poin pembahasan, keputusan, action items..."
            value={momDesc}
            onChange={(e) => setMomDesc(e.target.value)}
            rows={4}
          />
          <button
            type="button"
            className="para-hub__mom-input-confirm para-hub__mom-ai-submit"
            onClick={submitMomAI}
            disabled={!momDesc.trim() || aiLoading}
          >
            {aiLoading ? "⏳ Generating..." : "✨ Generate MOM"}
          </button>
        </div>
      )}

      {aiLoading && <div className="para-hub__mom-ai-loading">🤖 AI sedang menulis MOM...</div>}

      <div className="para-hub__task-input-row">
        <input className="para-hub__task-input" type="text" placeholder="Tambah task baru..."
          value={newTaskText} onChange={(e) => setNewTaskText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") addTask(); }}
        />
        <button type="button" className="para-hub__task-add-btn" onClick={addTask}>+ Add</button>
      </div>

      {renderBody()}
    </div>
  );
}
