import { useCallback, useEffect, useState } from "react";
import type PARAHubPlugin from "../main";
import type { DashboardTab, PARAProject, PARATask } from "../types";

interface WeeklyReviewProps {
  readonly plugin: PARAHubPlugin;
  readonly onNavigate: (tab: DashboardTab) => void;
}

interface ProjectSummary extends PARAProject {
  tasks: PARATask[];
}

const TERMINAL = ["done", "cancelled"];

export function WeeklyReview({ plugin, onNavigate }: WeeklyReviewProps) {
  const [summaries, setSummaries] = useState<ProjectSummary[]>([]);
  const [inboxCount, setInboxCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const projects = await plugin.loadProjects();
    const withTasks = await Promise.all(
      projects.map(async (p) => ({ ...p, tasks: await plugin.loadTasks(p.path) }))
    );
    setSummaries(withTasks);
    const inbox = await plugin.loadInboxFiles();
    setInboxCount(inbox.length);
    setLoading(false);
  }, [plugin]);

  useEffect(() => { load(); }, [load]);

  const createReviewNote = async () => {
    const now = new Date();
    const date = now.toISOString().split("T")[0];
    const weekNum = Math.ceil(now.getDate() / 7);
    const month = now.toLocaleString("id-ID", { month: "long", year: "numeric" });

    const totalActive = summaries.reduce((n, p) => n + p.tasks.filter((t) => !TERMINAL.includes(t.status)).length, 0);
    const totalBlocked = summaries.reduce((n, p) => n + p.tasks.filter((t) => t.blockedBy).length, 0);

    const projectSection = summaries
      .map((p) => {
        const active = p.tasks.filter((t) => !TERMINAL.includes(t.status));
        if (!active.length) return null;
        return `### ${p.name}\n${active.map((t) => `- [ ] ${t.title}`).join("\n")}`;
      })
      .filter(Boolean)
      .join("\n\n");

    const content = [
      `---`,
      `date: ${date}`,
      `type: weekly-review`,
      `---`,
      ``,
      `# Weekly Review — Week ${weekNum} ${month}`,
      ``,
      `## Ringkasan`,
      ``,
      `| Metrik | Jumlah |`,
      `|---|---|`,
      `| Project aktif | ${summaries.length} |`,
      `| Task aktif | ${totalActive} |`,
      `| Task blocked | ${totalBlocked} |`,
      `| Item inbox | ${inboxCount} |`,
      ``,
      `## Review Tasks per Project`,
      ``,
      projectSection || "_Tidak ada task aktif._",
      ``,
      `## Refleksi`,
      ``,
      `### Yang berjalan baik:`,
      ``,
      ``,
      `### Yang perlu diperbaiki:`,
      ``,
      ``,
      `## Rencana Minggu Depan`,
      ``,
      `- [ ] `,
      ``,
    ].join("\n");

    const path = `${plugin.settings.areasFolder}/Weekly Review/${date}-weekly-review.md`;
    await plugin.createNote(path, content);
  };

  if (loading) return <div className="para-hub__empty" style={{ padding: "20px" }}>Memuat review...</div>;

  const totalActive = summaries.reduce((n, p) => n + p.tasks.filter((t) => !TERMINAL.includes(t.status)).length, 0);
  const totalBlocked = summaries.reduce((n, p) => n + p.tasks.filter((t) => t.blockedBy).length, 0);
  const totalDone = summaries.reduce((n, p) => n + p.tasks.filter((t) => t.status === "done").length, 0);

  return (
    <div className="para-hub__review">
      <div className="para-hub__review-header">
        <h2 className="para-hub__review-title">Weekly Review</h2>
        <button type="button" className="para-hub__review-create-btn" onClick={createReviewNote}>
          📝 Buat Catatan Review
        </button>
      </div>

      {/* Summary stats */}
      <div className="para-hub__review-stats">
        <div className="para-hub__review-stat">
          <div className="para-hub__review-stat-num">{summaries.length}</div>
          <div className="para-hub__review-stat-label">Project</div>
        </div>
        <div className="para-hub__review-stat">
          <div className="para-hub__review-stat-num">{totalActive}</div>
          <div className="para-hub__review-stat-label">Task Aktif</div>
        </div>
        <div className="para-hub__review-stat">
          <div className="para-hub__review-stat-num">{totalDone}</div>
          <div className="para-hub__review-stat-label">Selesai</div>
        </div>
        {totalBlocked > 0 && (
          <div className="para-hub__review-stat para-hub__review-stat--warn">
            <div className="para-hub__review-stat-num">{totalBlocked}</div>
            <div className="para-hub__review-stat-label">Blocked</div>
          </div>
        )}
        <button
          type="button"
          className={`para-hub__review-stat para-hub__review-stat--inbox${inboxCount > 0 ? " para-hub__review-stat--warn" : ""}`}
          onClick={() => onNavigate("inbox")}
          title="Buka Inbox Triage"
        >
          <div className="para-hub__review-stat-num">{inboxCount}</div>
          <div className="para-hub__review-stat-label">Inbox ↗</div>
        </button>
      </div>

      {/* Per-project breakdown */}
      <div className="para-hub__review-projects">
        {summaries.length === 0 ? (
          <div className="para-hub__empty">Belum ada project.</div>
        ) : (
          summaries.map((p) => {
            const active = p.tasks.filter((t) => !TERMINAL.includes(t.status));
            const done = p.tasks.filter((t) => t.status === "done");
            const blocked = p.tasks.filter((t) => t.blockedBy);
            return (
              <div key={p.path} className="para-hub__review-project">
                <div className="para-hub__review-project-header">
                  <span className="para-hub__review-project-name">{p.name}</span>
                  <span className="para-hub__review-project-meta">
                    {active.length} aktif
                    {done.length > 0 && <span className="para-hub__review-meta-done"> · {done.length} selesai</span>}
                    {blocked.length > 0 && <span className="para-hub__review-meta-blocked"> · {blocked.length} blocked</span>}
                  </span>
                </div>
                {blocked.map((t) => (
                  <div key={t.id} className="para-hub__review-blocked">
                    <span className="para-hub__review-blocked-icon">⬅</span>
                    <span><strong>{t.title}</strong></span>
                    <span className="para-hub__review-blocked-by">blocked by: {t.blockedBy}</span>
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
