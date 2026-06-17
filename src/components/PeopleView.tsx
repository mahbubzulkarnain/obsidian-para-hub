import { useCallback, useEffect, useState } from "react";
import type PARAHubPlugin from "../main";
import type { PARATask, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";

interface PeopleViewProps {
  readonly plugin: PARAHubPlugin;
}

const EMPTY_FORM = { name: "", role: "", phone: "", email: "", avatar: "", notes: "" };

function MemberAvatar({ member, size = "md" }: { member: TeamMember; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={`para-hub__avatar para-hub__avatar--${size}`}
      style={{ background: getAvatarColor(member.id) }}
      title={member.name}
    >
      {member.avatar || getInitials(member.name)}
    </span>
  );
}

interface MemberFormProps {
  readonly initial?: typeof EMPTY_FORM;
  readonly onSave: (data: typeof EMPTY_FORM) => void;
  readonly onCancel: () => void;
  readonly saveLabel?: string;
}

function MemberForm({ initial = EMPTY_FORM, onSave, onCancel, saveLabel = "Simpan" }: MemberFormProps) {
  const [form, setForm] = useState(initial);
  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="para-hub__member-form">
      <div className="para-hub__member-form-row">
        <div className="para-hub__member-form-field">
          <label className="para-hub__member-form-label">Nama *</label>
          <input className="para-hub__member-form-input" type="text" placeholder="Alice Brown" value={form.name} onChange={set("name")} />
        </div>
        <div className="para-hub__member-form-field">
          <label className="para-hub__member-form-label">Role / Jabatan</label>
          <input className="para-hub__member-form-input" type="text" placeholder="Product Manager" value={form.role} onChange={set("role")} />
        </div>
      </div>
      <div className="para-hub__member-form-row">
        <div className="para-hub__member-form-field">
          <label className="para-hub__member-form-label">📱 No. Telepon</label>
          <input className="para-hub__member-form-input" type="tel" placeholder="+62 812-xxxx-xxxx" value={form.phone} onChange={set("phone")} />
        </div>
        <div className="para-hub__member-form-field">
          <label className="para-hub__member-form-label">✉️ Email</label>
          <input className="para-hub__member-form-input" type="email" placeholder="alice@company.com" value={form.email} onChange={set("email")} />
        </div>
      </div>
      <div className="para-hub__member-form-row">
        <div className="para-hub__member-form-field" style={{ flex: "0 0 100px" }}>
          <label className="para-hub__member-form-label">Avatar (emoji)</label>
          <input className="para-hub__member-form-input" type="text" placeholder="😀" value={form.avatar} onChange={set("avatar")} maxLength={2} />
        </div>
        <div className="para-hub__member-form-field">
          <label className="para-hub__member-form-label">Catatan</label>
          <input className="para-hub__member-form-input" type="text" placeholder="Info tambahan..." value={form.notes} onChange={set("notes")} />
        </div>
      </div>
      <div className="para-hub__member-form-actions">
        <button type="button" className="para-hub__member-form-cancel" onClick={onCancel}>Batalkan</button>
        <button
          type="button"
          className="para-hub__member-form-save"
          onClick={() => { if (form.name.trim()) onSave(form); }}
          disabled={!form.name.trim()}
        >
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

export function PeopleView({ plugin }: PeopleViewProps) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [taskCounts, setTaskCounts] = useState<Map<string, number>>(new Map());
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setMembers([...plugin.settings.teamMembers]);
    const allTasks: PARATask[] = await plugin.loadAllTasks();
    const counts = new Map<string, number>();
    allTasks.forEach((t) => t.assignees?.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1)));
    setTaskCounts(counts);
  }, [plugin]);

  useEffect(() => { refresh(); }, [refresh]);

  const saveMember = async (data: typeof EMPTY_FORM, existingId?: string) => {
    const id = existingId ?? data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      + "-" + Date.now().toString(36);

    const member: TeamMember = {
      id,
      name: data.name.trim(),
      role: data.role.trim() || undefined,
      phone: data.phone.trim() || undefined,
      email: data.email.trim() || undefined,
      avatar: data.avatar.trim() || undefined,
      notes: data.notes.trim() || undefined,
    };

    if (existingId) {
      plugin.settings.teamMembers = plugin.settings.teamMembers.map((m) => m.id === existingId ? member : m);
    } else {
      plugin.settings.teamMembers.push(member);
      // Create member file when new member is added
      await (plugin as any).createMemberFile(member);
    }

    await plugin.saveSettings();
    setShowAddForm(false);
    setEditingId(null);
    await refresh();
  };

  const removeMember = async (id: string) => {
    plugin.settings.teamMembers = plugin.settings.teamMembers.filter((m) => m.id !== id);
    await plugin.saveSettings();
    await refresh();
  };

  return (
    <div className="para-hub__people">
      <div className="para-hub__people-header">
        <h2 className="para-hub__people-title">People</h2>
        {!showAddForm && (
          <button type="button" className="para-hub__people-add-btn" onClick={() => setShowAddForm(true)}>
            + Tambah Anggota
          </button>
        )}
      </div>

      {showAddForm && (
        <div className="para-hub__people-add-form">
          <div className="para-hub__people-form-title">Anggota Baru</div>
          <MemberForm
            onSave={(data) => saveMember(data)}
            onCancel={() => setShowAddForm(false)}
            saveLabel="Tambah"
          />
        </div>
      )}

      {members.length === 0 && !showAddForm ? (
        <div className="para-hub__empty">Belum ada anggota tim. Klik "+ Tambah Anggota" untuk mulai.</div>
      ) : (
        <div className="para-hub__member-list">
          {members.map((m) => {
            const count = taskCounts.get(m.id) ?? 0;
            const isEditing = editingId === m.id;
            return (
              <div key={m.id} className="para-hub__member-card">
                <div className="para-hub__member-card-main">
                  <MemberAvatar member={m} size="lg" />

                  <div className="para-hub__member-info">
                    <div className="para-hub__member-name">{m.name}</div>
                    {m.role && <div className="para-hub__member-role">{m.role}</div>}
                    <div className="para-hub__member-contacts">
                      {m.phone && (
                        <a href={`tel:${m.phone}`} className="para-hub__member-contact">
                          📱 {m.phone}
                        </a>
                      )}
                      {m.email && (
                        <a href={`mailto:${m.email}`} className="para-hub__member-contact">
                          ✉️ {m.email}
                        </a>
                      )}
                    </div>
                    {m.notes && <div className="para-hub__member-notes">{m.notes}</div>}
                  </div>

                  <div className="para-hub__member-meta">
                    {count > 0 && (
                      <div className="para-hub__member-task-count">
                        {count} task
                      </div>
                    )}
                    <div className="para-hub__member-actions">
                      <button
                        type="button"
                        className="para-hub__member-edit-btn"
                        onClick={() => setEditingId(isEditing ? null : m.id)}
                      >
                        {isEditing ? "✕" : "✎"}
                      </button>
                      <button
                        type="button"
                        className="para-hub__member-delete-btn"
                        onClick={() => removeMember(m.id)}
                        title="Hapus anggota"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>

                {isEditing && (
                  <MemberForm
                    initial={{ name: m.name, role: m.role ?? "", phone: m.phone ?? "", email: m.email ?? "", avatar: m.avatar ?? "", notes: m.notes ?? "" }}
                    onSave={(data) => saveMember(data, m.id)}
                    onCancel={() => setEditingId(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
