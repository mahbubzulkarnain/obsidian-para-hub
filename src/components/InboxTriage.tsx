import { useCallback, useEffect, useMemo, useState } from "react";
import type PARAHubPlugin from "../main";
import type { InboxFile, PARAProject } from "../types";

interface InboxTriageProps {
  readonly plugin: PARAHubPlugin;
}

type DateGroup = { label: string; files: InboxFile[] };

function groupByDate(files: InboxFile[]): DateGroup[] {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 7);

  const today: InboxFile[] = [];
  const thisWeek: InboxFile[] = [];
  const older: InboxFile[] = [];

  for (const f of files) {
    const d = new Date(f.created); d.setHours(0, 0, 0, 0);
    if (d.getTime() === now.getTime()) today.push(f);
    else if (d >= weekAgo) thisWeek.push(f);
    else older.push(f);
  }

  return [
    ...(today.length ? [{ label: "Hari ini", files: today }] : []),
    ...(thisWeek.length ? [{ label: "Minggu ini", files: thisWeek }] : []),
    ...(older.length ? [{ label: "Lebih lama", files: older }] : []),
  ];
}

export function InboxTriage({ plugin }: InboxTriageProps) {
  const [files, setFiles] = useState<InboxFile[]>([]);
  const [projects, setProjects] = useState<PARAProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    const [f, p] = await Promise.all([plugin.loadInboxFiles(), plugin.loadProjects()]);
    setFiles(f);
    setProjects(p);
    setLoading(false);
  }, [plugin]);

  useEffect(() => { refresh(); }, [refresh]);

  const moveTo = async (file: InboxFile, targetFolder: string) => {
    await plugin.moveInboxFile(file.path, targetFolder);
    await refresh();
  };

  const handleDelete = async (file: InboxFile) => {
    if (confirm(`Hapus "${file.basename}"? File akan dipindah ke Trash.`)) {
      await plugin.deleteInboxFile(file.path);
      await refresh();
    }
  };

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

  const displayFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? files.filter(f => f.basename.toLowerCase().includes(q)) : files;
  }, [files, search]);

  const groups = useMemo(() => groupByDate(displayFiles), [displayFiles]);

  if (loading) return <div className="para-hub__empty" style={{ padding: "20px" }}>Memuat inbox...</div>;

  return (
    <div className="para-hub__inbox">
      <div className="para-hub__inbox-header">
        <h2 className="para-hub__inbox-title">📥 Inbox Triage</h2>
        {files.length > 0 && <span className="para-hub__inbox-count">{files.length} item</span>}
      </div>

      {/* Search bar */}
      {files.length > 0 && (
        <input
          className="para-hub__inbox-search"
          type="text"
          placeholder="🔍 Filter nama file..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      )}

      {/* Empty state */}
      {files.length === 0 && (
        <div className="para-hub__inbox-empty">
          <div className="para-hub__inbox-empty-icon">📭</div>
          <p>Inbox kosong.</p>
          <p className="para-hub__inbox-empty-hint">
            Gunakan <kbd>Ctrl+P</kbd> → Quick Capture untuk menambah item.
          </p>
        </div>
      )}

      {/* No search result */}
      {files.length > 0 && displayFiles.length === 0 && (
        <div className="para-hub__inbox-empty">
          <div className="para-hub__inbox-empty-icon">🔍</div>
          <p>Tidak ada file yang cocok dengan "{search}"</p>
        </div>
      )}

      {/* Grouped file list */}
      {groups.map(group => (
        <div key={group.label} className="para-hub__inbox-group">
          <div className="para-hub__inbox-group-label">{group.label}</div>
          {group.files.map(file => (
            <div key={file.path} className="para-hub__inbox-card">
              {/* Header row */}
              <div className="para-hub__inbox-card-header">
                <button
                  className="para-hub__inbox-card-title"
                  onClick={() => plugin.openFile(file.path)}
                  type="button"
                >
                  {file.basename}
                </button>
                <div className="para-hub__inbox-card-meta">
                  {file.wordCount > 0 && (
                    <span className="para-hub__inbox-card-wordcount">
                      {file.wordCount} kata
                    </span>
                  )}
                  <span className="para-hub__inbox-card-date">
                    {formatDate(file.created)}
                  </span>
                </div>
              </div>

              {/* Preview */}
              {file.preview && (
                <div className="para-hub__inbox-card-preview">{file.preview}</div>
              )}

              {/* Actions */}
              <div className="para-hub__inbox-card-actions">
                {projects.length > 0 && (
                  <select
                    className="para-hub__inbox-card-select"
                    defaultValue=""
                    onChange={e => {
                      if (e.target.value) moveTo(file, e.target.value);
                      e.target.value = "";
                    }}
                  >
                    <option value="" disabled>→ Project...</option>
                    {projects.map(p => (
                      <option key={p.path} value={`${p.path}/Notes`}>{p.name}</option>
                    ))}
                  </select>
                )}
                <button
                  className="para-hub__inbox-card-btn para-hub__inbox-card-btn--areas"
                  onClick={() => moveTo(file, plugin.settings.areasFolder)}
                  type="button"
                >📁 Areas</button>
                <button
                  className="para-hub__inbox-card-btn para-hub__inbox-card-btn--resources"
                  onClick={() => moveTo(file, plugin.settings.resourcesFolder)}
                  type="button"
                >🗂 Resources</button>
                <button
                  className="para-hub__inbox-card-btn para-hub__inbox-card-btn--archive"
                  onClick={() => moveTo(file, plugin.settings.archiveFolder)}
                  type="button"
                >🗃 Archive</button>
                <button
                  className="para-hub__inbox-card-btn para-hub__inbox-card-btn--delete"
                  onClick={() => handleDelete(file)}
                  type="button"
                >🗑</button>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
