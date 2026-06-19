import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type PARAHubPlugin from "../main";
import type { FolderEntry, PARAProject, PARATask, PARATaskStatus, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";

interface ProjectViewProps {
  readonly plugin: PARAHubPlugin;
  readonly project: PARAProject;
}

const TERMINAL = ["done", "cancelled"];

function formatDate(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  return `${Math.floor(d / 30)} bln lalu`;
}

// ─── Task Overview ────────────────────────────────────────────────────────────

function TaskOverview({ tasks, statuses }: { tasks: PARATask[]; statuses: PARATaskStatus[] }) {
  const counts = useMemo(() => {
    const m = new Map(statuses.map((s) => [s.id, 0]));
    for (const t of tasks) m.set(t.status, (m.get(t.status) ?? 0) + 1);
    return m;
  }, [tasks, statuses]);

  const total = tasks.length;
  const active = tasks.filter((t) => !TERMINAL.includes(t.status)).length;
  const blocked = tasks.filter((t) => t.blockedBy && !TERMINAL.includes(t.status)).length;

  return (
    <div className="para-hub__pv-overview">
      <div className="para-hub__pv-overview-totals">
        <div className="para-hub__pv-total-chip para-hub__pv-total-chip--active">
          <span className="para-hub__pv-total-num">{active}</span>
          <span className="para-hub__pv-total-label">aktif</span>
        </div>
        <div className="para-hub__pv-total-chip">
          <span className="para-hub__pv-total-num">{total}</span>
          <span className="para-hub__pv-total-label">total</span>
        </div>
        {blocked > 0 && (
          <div className="para-hub__pv-total-chip para-hub__pv-total-chip--blocked">
            <span className="para-hub__pv-total-num">{blocked}</span>
            <span className="para-hub__pv-total-label">blocked</span>
          </div>
        )}
      </div>

      <div className="para-hub__pv-status-grid">
        {statuses.map((s) => {
          const n = counts.get(s.id) ?? 0;
          const pct = total > 0 ? Math.round((n / total) * 100) : 0;
          return (
            <div key={s.id} className={`para-hub__pv-status-card para-hub__pv-status-card--${s.id}`}>
              <div className="para-hub__pv-status-card-top">
                <span className="para-hub__pv-status-icon">{s.icon}</span>
                <span className="para-hub__pv-status-num">{n}</span>
              </div>
              <div className="para-hub__pv-status-label">{s.label}</div>
              <div className="para-hub__pv-status-bar">
                <div className="para-hub__pv-status-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Assignee Workload ────────────────────────────────────────────────────────

function AssigneeWorkload({ tasks, members }: { tasks: PARATask[]; members: TeamMember[] }) {
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const workload = useMemo(() => {
    const map = new Map<string, { member: TeamMember | null; active: number; total: number }>();

    for (const task of tasks) {
      if (!task.assignees?.length) {
        const key = "__none__";
        const cur = map.get(key) ?? { member: null, active: 0, total: 0 };
        map.set(key, {
          member: null,
          active: cur.active + (!TERMINAL.includes(task.status) ? 1 : 0),
          total: cur.total + 1,
        });
      } else {
        for (const id of task.assignees) {
          const member = memberMap.get(id) ?? null;
          const cur = map.get(id) ?? { member, active: 0, total: 0 };
          map.set(id, {
            member: member ?? cur.member,
            active: cur.active + (!TERMINAL.includes(task.status) ? 1 : 0),
            total: cur.total + 1,
          });
        }
      }
    }

    return [...map.values()].sort((a, b) => b.active - a.active);
  }, [tasks, memberMap]);

  const maxActive = Math.max(...workload.map((w) => w.active), 1);

  if (workload.length === 0) return null;

  return (
    <div className="para-hub__pv-section">
      <div className="para-hub__pv-section-header para-hub__pv-section-header--static">
        <span className="para-hub__pv-section-title">👥 Workload</span>
        <span className="para-hub__pv-section-count">{workload.filter((w) => w.member).length} orang</span>
      </div>
      <div className="para-hub__pv-section-body">
        {workload.map((w, i) => {
          const barPct = maxActive > 0 ? (w.active / maxActive) * 100 : 0;
          const key = w.member?.id ?? "__none__";
          return (
            <div key={key} className="para-hub__pv-workload-row">
              {w.member ? (
                <span
                  className="para-hub__avatar para-hub__avatar--sm"
                  style={{ background: getAvatarColor(w.member.id) }}
                  title={w.member.name}
                >
                  {w.member.avatar || getInitials(w.member.name)}
                </span>
              ) : (
                <span className="para-hub__avatar para-hub__avatar--sm para-hub__avatar--none" title="Unassigned">—</span>
              )}
              <span className="para-hub__pv-workload-name">
                {w.member?.name ?? "Unassigned"}
              </span>
              <div className="para-hub__pv-workload-bar">
                <div className="para-hub__pv-workload-bar-fill" style={{ width: `${barPct}%` }} />
              </div>
              <span className="para-hub__pv-workload-count">
                <strong>{w.active}</strong>
                <span className="para-hub__pv-workload-total"> / {w.total}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── File section ─────────────────────────────────────────────────────────────

interface FileSectionProps {
  readonly title: string;
  readonly icon: string;
  readonly files: FolderEntry[];
  readonly onOpen: (path: string) => void;
  readonly onNew?: () => void;
  readonly newLabel?: string;
  readonly extraAction?: ReactNode;
}

function FileSection({ title, icon, files, onOpen, onNew, newLabel = "+ New", extraAction }: FileSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const MAX = 5;
  const shown = showAll ? files : files.slice(0, MAX);

  return (
    <div className="para-hub__pv-section">
      <div className="para-hub__pv-section-header" onClick={() => setCollapsed((c) => !c)}>
        <span className="para-hub__pv-section-chevron">{collapsed ? "▶" : "▼"}</span>
        <span className="para-hub__pv-section-title">{icon} {title}</span>
        <span className="para-hub__pv-section-count">{files.length}</span>
        {!collapsed && extraAction}
        {!collapsed && onNew && (
          <button type="button" className="para-hub__pv-section-action"
            onClick={(e) => { e.stopPropagation(); onNew(); }}>
            {newLabel}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="para-hub__pv-section-body">
          {files.length === 0 ? (
            <div className="para-hub__pv-empty">Belum ada file.</div>
          ) : (
            <>
              <ul className="para-hub__pv-files">
                {shown.map((f) => (
                  <li key={f.path}>
                    <button type="button" className="para-hub__pv-file" onClick={() => onOpen(f.path)}>
                      <span className="para-hub__pv-file-name">{f.name}</span>
                      {f.modified && <span className="para-hub__pv-file-date">{formatDate(f.modified)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              {files.length > MAX && (
                <button type="button" className="para-hub__pv-show-more" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "▲ Lebih sedikit" : `▼ ${files.length - MAX} lagi`}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── MOM section ──────────────────────────────────────────────────────────────

function MOMSection({ plugin, project, files, onRefresh }: {
  plugin: PARAHubPlugin; project: PARAProject; files: FolderEntry[]; onRefresh: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [aiMode, setAiMode] = useState(false);
  const [aiDesc, setAiDesc] = useState("");
  const [aiTitle, setAiTitle] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const hasAI = plugin.settings.aiProvider === "claude-code" || plugin.settings.aiProvider === "ollama" || !!plugin.settings.aiApiKey;
  const MAX = 5;
  const shown = showAll ? files : files.slice(0, MAX);

  const cancelAI = () => { setAiMode(false); setAiDesc(""); setAiTitle(""); };

  const submitAI = async () => {
    if (!aiDesc.trim()) return;
    const t = aiTitle.trim() || undefined;
    cancelAI();
    setAiLoading(true);
    try {
      const content = await plugin.generateMOMContent(aiDesc, t);
      const date = new Date().toISOString().split("T")[0];
      const safe = t ? t.replace(/[\\/:*?"<>|]/g, "-") : "Meeting";
      const fp = `${project.path}/MOM/${date} ${safe}.md`;
      await plugin.app.vault.createFolder(`${project.path}/MOM`).catch(() => {});
      if (!plugin.app.vault.getAbstractFileByPath(fp)) await plugin.app.vault.create(fp, content);
      await plugin.openFile(fp);
      onRefresh();
    } finally { setAiLoading(false); }
  };

  return (
    <div className="para-hub__pv-section">
      <div className="para-hub__pv-section-header" onClick={() => {}}>
        <span className="para-hub__pv-section-chevron">▼</span>
        <span className="para-hub__pv-section-title">📝 MOM</span>
        <span className="para-hub__pv-section-count">{files.length}</span>
        {hasAI && (
          <button type="button" className="para-hub__pv-section-action para-hub__pv-section-action--ai"
            onClick={(e) => { e.stopPropagation(); setAiMode(true); }}>
            🤖 AI
          </button>
        )}
        <button type="button" className="para-hub__pv-section-action"
          onClick={(e) => { e.stopPropagation(); plugin.openMOMForm(project.path); }}>
          + MOM
        </button>
      </div>

      <div className="para-hub__pv-section-body">
        {aiMode && (
          <div className="para-hub__pv-ai-form">
            <input className="para-hub__pv-inline-input" type="text" placeholder="Judul meeting (opsional)"
              value={aiTitle} onChange={(e) => setAiTitle(e.target.value)} />
            <textarea className="para-hub__pv-ai-desc" rows={3} autoFocus
              placeholder="Deskripsikan meeting: agenda, peserta, keputusan, action items..."
              value={aiDesc} onChange={(e) => setAiDesc(e.target.value)} />
            <div className="para-hub__pv-ai-actions">
              <button type="button" className="para-hub__pv-inline-cancel" onClick={cancelAI}>Batal</button>
              <button type="button" className="para-hub__pv-inline-confirm" onClick={submitAI}
                disabled={!aiDesc.trim() || aiLoading}>
                {aiLoading ? "⏳ Generating..." : "✨ Generate MOM"}
              </button>
            </div>
          </div>
        )}

        {files.length === 0 && !aiMode ? (
          <div className="para-hub__pv-empty">Belum ada MOM. Klik + MOM untuk mulai.</div>
        ) : (
          <>
            <ul className="para-hub__pv-files">
              {shown.map((f) => (
                <li key={f.path}>
                  <button type="button" className="para-hub__pv-file" onClick={() => plugin.openFile(f.path)}>
                    <span className="para-hub__pv-file-name">{f.name}</span>
                    {f.modified && <span className="para-hub__pv-file-date">{formatDate(f.modified)}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {files.length > MAX && (
              <button type="button" className="para-hub__pv-show-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "▲ Lebih sedikit" : `▼ ${files.length - MAX} lagi`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Project View ─────────────────────────────────────────────────────────────

export function ProjectView({ plugin, project }: ProjectViewProps) {
  const [tasks, setTasks] = useState<PARATask[]>([]);
  const [momFiles, setMomFiles] = useState<FolderEntry[]>([]);
  const [noteFiles, setNoteFiles] = useState<FolderEntry[]>([]);
  const [ideaFiles, setIdeaFiles] = useState<FolderEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;

  const refresh = useCallback(async () => {
    setLoading(true);
    const [t, mom, notes, ideas] = await Promise.all([
      plugin.loadTasks(project.path),
      plugin.loadFolderContents(`${project.path}/MOM`),
      plugin.loadFolderContents(`${project.path}/Notes`),
      plugin.loadFolderContents(`${project.path}/Ideas`),
    ]);
    console.log(`[ProjectView] Loaded ${t.length} tasks for project: ${project.path}`, t);
    setTasks(t);
    setMomFiles(mom.filter((f) => !f.isFolder).sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0)));
    setNoteFiles(notes.filter((f) => !f.isFolder).sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0)));
    setIdeaFiles(ideas.filter((f) => !f.isFolder).sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0)));
    setLoading(false);
  }, [plugin, project.path]);

  useEffect(() => { refresh(); }, [refresh]);

  const createNote = async (subfolder: string) => {
    const date = new Date().toISOString().split("T")[0];
    await plugin.createNote(`${project.path}/${subfolder}/${date} Untitled.md`, `# Untitled\n\n`);
    refresh();
  };

  if (loading) return <div className="para-hub__empty">Memuat project...</div>;

  return (
    <div className="para-hub__project-view">
      {/* Header */}
      <div className="para-hub__pv-header">
        <h2 className="para-hub__pv-title">{project.name}</h2>
        <span className={`para-hub__pv-badge para-hub__project-status--${project.status}`}>{project.status}</span>
        {project.created && <span className="para-hub__pv-created">dibuat {project.created}</span>}
      </div>

      {/* Task overview */}
      <TaskOverview tasks={tasks} statuses={statuses} />

      {/* Workload */}
      {tasks.length > 0 && <AssigneeWorkload tasks={tasks} members={members} />}

      {/* File sections */}
      <div className="para-hub__pv-sections">
        <MOMSection plugin={plugin} project={project} files={momFiles} onRefresh={refresh} />

        <FileSection title="Notes" icon="📄" files={noteFiles}
          onOpen={(p) => plugin.openFile(p)}
          onNew={() => createNote("Notes")} newLabel="+ Note" />

        <FileSection title="Ideas" icon="💡" files={ideaFiles}
          onOpen={(p) => plugin.openFile(p)}
          onNew={() => createNote("Ideas")} newLabel="+ Idea" />
      </div>
    </div>
  );
}
