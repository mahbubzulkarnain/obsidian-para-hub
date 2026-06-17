import { useCallback, useEffect, useRef, useState } from "react";
import type PARAHubPlugin from "../main";
import type { FolderEntry } from "../types";

interface FolderViewProps {
  readonly plugin: PARAHubPlugin;
  readonly rootPath: string;
  readonly title: string;
}

interface Section {
  name: string;
  path: string;
  files: FolderEntry[];
}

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

// ─── Inline text input ────────────────────────────────────────────────────────

interface InlineInputProps {
  readonly placeholder: string;
  readonly onConfirm: (value: string) => void;
  readonly onCancel: () => void;
  readonly autoFocusRef?: React.RefObject<HTMLInputElement>;
}

function InlineInput({ placeholder, onConfirm, onCancel, autoFocusRef }: InlineInputProps) {
  const [value, setValue] = useState("");
  const localRef = useRef<HTMLInputElement>(null);
  const ref = autoFocusRef ?? localRef;

  useEffect(() => { setTimeout(() => ref.current?.focus(), 0); }, [ref]);

  return (
    <div className="para-hub__section-inline-input">
      <input
        ref={ref}
        className="para-hub__section-input"
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { const v = value.trim(); if (v) onConfirm(v); else onCancel(); }
          if (e.key === "Escape") onCancel();
        }}
      />
      <button type="button" className="para-hub__section-input-confirm"
        onClick={() => { const v = value.trim(); if (v) onConfirm(v); else onCancel(); }}>
        ✓
      </button>
      <button type="button" className="para-hub__section-input-cancel" onClick={onCancel}>✕</button>
    </div>
  );
}

// ─── Single section ───────────────────────────────────────────────────────────

interface SectionCardProps {
  readonly section: Section;
  readonly isCollapsed: boolean;
  readonly onToggle: () => void;
  readonly onAddNote: (sectionPath: string, name: string) => void;
  readonly onOpenFile: (path: string) => void;
}

function SectionCard({ section, isCollapsed, onToggle, onAddNote, onOpenFile }: SectionCardProps) {
  const [addingNote, setAddingNote] = useState(false);

  const startAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    setAddingNote(true);
  };

  return (
    <div className="para-hub__section-card">
      {/* Section header */}
      <div className="para-hub__section-header" onClick={onToggle}>
        <span className="para-hub__section-chevron">{isCollapsed ? "▶" : "▼"}</span>
        <span className="para-hub__section-name">{section.name}</span>
        <span className="para-hub__section-count">
          {section.files.length} {section.files.length === 1 ? "catatan" : "catatan"}
        </span>
        {!isCollapsed && (
          <button type="button" className="para-hub__section-add-note-btn" onClick={startAdd}>
            + Note
          </button>
        )}
      </div>

      {/* Section body */}
      {!isCollapsed && (
        <div className="para-hub__section-body">
          {section.files.length === 0 && !addingNote && (
            <div className="para-hub__section-empty">Belum ada catatan di sini.</div>
          )}

          {section.files.map((file) => (
            <button
              key={file.path}
              type="button"
              className="para-hub__section-file"
              onClick={() => onOpenFile(file.path)}
            >
              <span className="para-hub__section-file-icon">📄</span>
              <span className="para-hub__section-file-name">{file.name}</span>
              {file.modified && (
                <span className="para-hub__section-file-date">{formatDate(file.modified)}</span>
              )}
            </button>
          ))}

          {addingNote && (
            <InlineInput
              placeholder="Nama catatan..."
              onConfirm={(name) => { setAddingNote(false); onAddNote(section.path, name); }}
              onCancel={() => setAddingNote(false)}
            />
          )}

          {/* Inline add trigger at bottom if not already adding */}
          {!addingNote && (
            <button type="button" className="para-hub__section-add-file-row" onClick={() => setAddingNote(true)}>
              + Tambah catatan
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main FolderView ──────────────────────────────────────────────────────────

export function FolderView({ plugin, rootPath, title }: FolderViewProps) {
  const [sections, setSections] = useState<Section[]>([]);
  const [rootFiles, setRootFiles] = useState<FolderEntry[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [addingSection, setAddingSection] = useState(false);
  const [addingRootNote, setAddingRootNote] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const root = await plugin.loadFolderContents(rootPath);
    const files = root.filter((e) => !e.isFolder);
    const folders = root.filter((e) => e.isFolder);

    const sectionData = await Promise.all(
      folders.map(async (f) => {
        const contents = await plugin.loadFolderContents(f.path);
        return {
          name: f.name,
          path: f.path,
          files: contents.filter((e) => !e.isFolder),
        };
      })
    );

    setRootFiles(files);
    setSections(sectionData);
    setLoading(false);
  }, [plugin, rootPath]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { setSections([]); setRootFiles([]); setCollapsed(new Set()); }, [rootPath]);

  const toggleCollapse = (path: string) =>
    setCollapsed((prev) => { const next = new Set(prev); next.has(path) ? next.delete(path) : next.add(path); return next; });

  const handleAddNote = async (folderPath: string, name: string) => {
    await plugin.createFolderNote(folderPath, name);
    await refresh();
  };

  const handleAddSection = async (name: string) => {
    setAddingSection(false);
    await plugin.createSubFolder(rootPath, name);
    await refresh();
  };

  const handleAddRootNote = async (name: string) => {
    setAddingRootNote(false);
    await plugin.createFolderNote(rootPath, name);
    await refresh();
  };

  const isEmpty = sections.length === 0 && rootFiles.length === 0;

  return (
    <div className="para-hub__folder-view">
      {/* Header */}
      <div className="para-hub__folder-header">
        <h2 className="para-hub__folder-title">{title}</h2>
        <button
          type="button"
          className="para-hub__folder-action-btn para-hub__folder-action-btn--primary"
          onClick={() => setAddingSection(true)}
        >
          + Section
        </button>
        <button
          type="button"
          className="para-hub__folder-action-btn"
          onClick={() => setAddingRootNote(true)}
        >
          + Note
        </button>
      </div>

      {loading ? (
        <div className="para-hub__empty">Memuat...</div>
      ) : (
        <div className="para-hub__sections">
          {/* Root-level files (no section) */}
          {rootFiles.length > 0 && (
            <div className="para-hub__section-card para-hub__section-card--root">
              <div className="para-hub__section-header" onClick={() => toggleCollapse("__root__")}>
                <span className="para-hub__section-chevron">{collapsed.has("__root__") ? "▶" : "▼"}</span>
                <span className="para-hub__section-name">General</span>
                <span className="para-hub__section-count">{rootFiles.length} catatan</span>
              </div>
              {!collapsed.has("__root__") && (
                <div className="para-hub__section-body">
                  {rootFiles.map((file) => (
                    <button key={file.path} type="button" className="para-hub__section-file"
                      onClick={() => plugin.openFile(file.path)}>
                      <span className="para-hub__section-file-icon">📄</span>
                      <span className="para-hub__section-file-name">{file.name}</span>
                      {file.modified && <span className="para-hub__section-file-date">{formatDate(file.modified)}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sections */}
          {sections.map((section) => (
            <SectionCard
              key={section.path}
              section={section}
              isCollapsed={collapsed.has(section.path)}
              onToggle={() => toggleCollapse(section.path)}
              onAddNote={handleAddNote}
              onOpenFile={(p) => plugin.openFile(p)}
            />
          ))}

          {/* Add root note inline */}
          {addingRootNote && (
            <InlineInput
              placeholder="Nama catatan (tanpa section)..."
              onConfirm={handleAddRootNote}
              onCancel={() => setAddingRootNote(false)}
            />
          )}

          {/* Add section */}
          {addingSection && (
            <div className="para-hub__section-card para-hub__section-card--new">
              <InlineInput
                placeholder="Nama section baru..."
                onConfirm={handleAddSection}
                onCancel={() => setAddingSection(false)}
              />
            </div>
          )}

          {/* Empty state */}
          {isEmpty && !addingSection && !addingRootNote && (
            <div className="para-hub__folder-empty">
              <div className="para-hub__folder-empty-icon">📂</div>
              <div>Belum ada section atau catatan.</div>
              <div className="para-hub__folder-empty-hint">
                Klik <strong>+ Section</strong> untuk membuat kelompok, atau <strong>+ Note</strong> untuk langsung menulis.
              </div>
            </div>
          )}

          {/* Add section button at bottom */}
          {!isEmpty && !addingSection && (
            <button
              type="button"
              className="para-hub__section-add-section-btn"
              onClick={() => setAddingSection(true)}
            >
              + Tambah Section
            </button>
          )}
        </div>
      )}
    </div>
  );
}
