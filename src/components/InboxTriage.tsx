import { useCallback, useEffect, useState } from "react";
import type PARAHubPlugin from "../main";
import type { InboxFile, PARAProject } from "../types";

interface InboxTriageProps {
  readonly plugin: PARAHubPlugin;
}

export function InboxTriage({ plugin }: InboxTriageProps) {
  const [files, setFiles] = useState<InboxFile[]>([]);
  const [projects, setProjects] = useState<PARAProject[]>([]);
  const [loading, setLoading] = useState(true);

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

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

  if (loading) return <div className="para-hub__empty" style={{ padding: "20px" }}>Memuat inbox...</div>;

  return (
    <div className="para-hub__inbox">
      <div className="para-hub__inbox-header">
        <h2 className="para-hub__inbox-title">Inbox Triage</h2>
        {files.length > 0 && <span className="para-hub__inbox-count">{files.length} item</span>}
      </div>

      {files.length === 0 ? (
        <div className="para-hub__inbox-empty">
          <p>📥 Inbox kosong.</p>
          <p>Gunakan <strong>Quick Capture</strong> (Ctrl+P → Quick Capture) untuk menambahkan item.</p>
        </div>
      ) : (
        <div className="para-hub__inbox-list">
          {files.map((file) => (
            <div key={file.path} className="para-hub__inbox-item">
              <div className="para-hub__inbox-item-info">
                <button
                  type="button"
                  className="para-hub__inbox-item-name"
                  onClick={() => plugin.openFile(file.path)}
                  title="Buka file"
                >
                  {file.basename}
                </button>
                <span className="para-hub__inbox-item-date">{formatDate(file.created)}</span>
              </div>

              <div className="para-hub__inbox-actions">
                {/* Project destinations */}
                {projects.length > 0 && (
                  <div className="para-hub__inbox-action-group">
                    <span className="para-hub__inbox-action-label">→ Project:</span>
                    <select
                      className="para-hub__inbox-project-select"
                      defaultValue=""
                      onChange={async (e) => {
                        const val = e.target.value;
                        if (val) { await moveTo(file, val); e.target.value = ""; }
                      }}
                    >
                      <option value="" disabled>Pilih project...</option>
                      {projects.map((p) => (
                        <option key={p.path} value={`${p.path}/Notes`}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* PARA destinations */}
                <button type="button" className="para-hub__inbox-btn para-hub__inbox-btn--area" onClick={() => moveTo(file, plugin.settings.areasFolder)}>
                  → Areas
                </button>
                <button type="button" className="para-hub__inbox-btn para-hub__inbox-btn--resource" onClick={() => moveTo(file, plugin.settings.resourcesFolder)}>
                  → Resources
                </button>
                <button type="button" className="para-hub__inbox-btn para-hub__inbox-btn--archive" onClick={() => moveTo(file, plugin.settings.archiveFolder)}>
                  → Archive
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
