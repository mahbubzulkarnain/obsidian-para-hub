import { useState } from "react";
import type { MOMActionItem, MOMFormData, MOMParticipant, TeamMember } from "../types";

interface MOMFormProps {
  readonly teamMembers: TeamMember[];
  readonly defaultDate: string;
  readonly onSubmit: (data: MOMFormData) => void;
  readonly onCancel: () => void;
}

const emptyParticipant = (): MOMParticipant => ({ name: "", role: "", company: "" });
const emptyAction = (): MOMActionItem => ({ text: "", pic: "", deadline: "" });

export function MOMForm({ teamMembers, defaultDate, onSubmit, onCancel }: MOMFormProps) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [participants, setParticipants] = useState<MOMParticipant[]>([emptyParticipant()]);
  const [agenda, setAgenda] = useState<string[]>(["", "", ""]);
  const [discussion, setDiscussion] = useState("");
  const [decisions, setDecisions] = useState("");
  const [actionItems, setActionItems] = useState<MOMActionItem[]>([emptyAction()]);

  // Participants
  const updateParticipant = (i: number, field: keyof MOMParticipant, v: string) =>
    setParticipants(participants.map((p, idx) => (idx === i ? { ...p, [field]: v } : p)));
  const addParticipant = () => setParticipants([...participants, emptyParticipant()]);
  const removeParticipant = (i: number) =>
    setParticipants(participants.filter((_, idx) => idx !== i));

  // Agenda
  const updateAgenda = (i: number, v: string) =>
    setAgenda(agenda.map((a, idx) => (idx === i ? v : a)));
  const addAgenda = () => setAgenda([...agenda, ""]);
  const removeAgenda = (i: number) => setAgenda(agenda.filter((_, idx) => idx !== i));

  // Action items
  const updateAction = (i: number, field: keyof MOMActionItem, v: string) =>
    setActionItems(actionItems.map((a, idx) => (idx === i ? { ...a, [field]: v } : a)));
  const addAction = () => setActionItems([...actionItems, emptyAction()]);
  const removeAction = (i: number) =>
    setActionItems(actionItems.filter((_, idx) => idx !== i));

  const handleSubmit = () => {
    onSubmit({ title, date, participants, agenda, discussion, decisions, actionItems });
  };

  return (
    <div className="para-hub__mom-form">
      <h3 className="para-hub__mom-form-title">📝 Buat MOM</h3>

      {/* Judul + Tanggal */}
      <div className="para-hub__mom-form-row">
        <div className="para-hub__mom-form-field para-hub__mom-form-field--grow">
          <label className="para-hub__mom-form-label">Judul Meeting</label>
          <input
            className="para-hub__mom-form-input"
            type="text"
            placeholder="Sprint Planning, Kickoff, Review..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </div>
        <div className="para-hub__mom-form-field">
          <label className="para-hub__mom-form-label">Tanggal</label>
          <input
            className="para-hub__mom-form-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      {/* Peserta */}
      <div className="para-hub__mom-form-field">
        <div className="para-hub__mom-form-label-row">
          <label className="para-hub__mom-form-label">Peserta</label>
          <button type="button" className="para-hub__mom-form-add-btn" onClick={addParticipant}>
            + Tambah
          </button>
        </div>
        <div className="para-hub__mom-form-action-header">
          <span className="para-hub__mom-form-col--name">Nama</span>
          <span className="para-hub__mom-form-col--role">Jabatan</span>
          <span className="para-hub__mom-form-col--company">Perusahaan</span>
        </div>
        {participants.map((p, i) => (
          <div key={i} className="para-hub__mom-form-list-row para-hub__mom-form-list-row--action">
            <input
              className="para-hub__mom-form-input para-hub__mom-form-col--name"
              type="text"
              placeholder="Nama..."
              value={p.name}
              onChange={(e) => updateParticipant(i, "name", e.target.value)}
            />
            <input
              className="para-hub__mom-form-input para-hub__mom-form-col--role"
              type="text"
              placeholder="Product Manager..."
              value={p.role}
              onChange={(e) => updateParticipant(i, "role", e.target.value)}
            />
            <input
              className="para-hub__mom-form-input para-hub__mom-form-col--company"
              type="text"
              placeholder="PT ABC..."
              value={p.company}
              onChange={(e) => updateParticipant(i, "company", e.target.value)}
            />
            {participants.length > 1 && (
              <button
                type="button"
                className="para-hub__mom-form-remove-btn"
                onClick={() => removeParticipant(i)}
                title="Hapus"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Agenda */}
      <div className="para-hub__mom-form-field">
        <div className="para-hub__mom-form-label-row">
          <label className="para-hub__mom-form-label">Agenda</label>
          <button type="button" className="para-hub__mom-form-add-btn" onClick={addAgenda}>
            + Tambah
          </button>
        </div>
        {agenda.map((item, i) => (
          <div key={i} className="para-hub__mom-form-list-row">
            <span className="para-hub__mom-form-list-num">{i + 1}.</span>
            <input
              className="para-hub__mom-form-input para-hub__mom-form-input--flex"
              type="text"
              placeholder={`Agenda ${i + 1}...`}
              value={item}
              onChange={(e) => updateAgenda(i, e.target.value)}
            />
            {agenda.length > 1 && (
              <button
                type="button"
                className="para-hub__mom-form-remove-btn"
                onClick={() => removeAgenda(i)}
                title="Hapus"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Pembahasan */}
      <div className="para-hub__mom-form-field">
        <label className="para-hub__mom-form-label">Pembahasan</label>
        <textarea
          className="para-hub__mom-form-textarea"
          rows={4}
          placeholder="Catat poin-poin yang dibahas dalam meeting..."
          value={discussion}
          onChange={(e) => setDiscussion(e.target.value)}
        />
      </div>

      {/* Keputusan */}
      <div className="para-hub__mom-form-field">
        <label className="para-hub__mom-form-label">Keputusan</label>
        <textarea
          className="para-hub__mom-form-textarea"
          rows={3}
          placeholder="Keputusan dan kesepakatan yang diambil..."
          value={decisions}
          onChange={(e) => setDecisions(e.target.value)}
        />
      </div>

      {/* Action Items */}
      <div className="para-hub__mom-form-field">
        <div className="para-hub__mom-form-label-row">
          <label className="para-hub__mom-form-label">Action Items</label>
          <button type="button" className="para-hub__mom-form-add-btn" onClick={addAction}>
            + Tambah
          </button>
        </div>
        <div className="para-hub__mom-form-action-header">
          <span className="para-hub__mom-form-col--task">Task</span>
          <span className="para-hub__mom-form-col--pic">PIC</span>
          <span className="para-hub__mom-form-col--dl">Deadline</span>
        </div>
        {actionItems.map((item, i) => (
          <div key={i} className="para-hub__mom-form-list-row para-hub__mom-form-list-row--action">
            <input
              className="para-hub__mom-form-input para-hub__mom-form-col--task"
              type="text"
              placeholder="Deskripsi action..."
              value={item.text}
              onChange={(e) => updateAction(i, "text", e.target.value)}
            />
            {teamMembers.length > 0 ? (
              <select
                className="para-hub__mom-form-input para-hub__mom-form-col--pic"
                value={item.pic}
                onChange={(e) => updateAction(i, "pic", e.target.value)}
              >
                <option value="">—</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </select>
            ) : (
              <input
                className="para-hub__mom-form-input para-hub__mom-form-col--pic"
                type="text"
                placeholder="PIC..."
                value={item.pic}
                onChange={(e) => updateAction(i, "pic", e.target.value)}
              />
            )}
            <input
              className="para-hub__mom-form-input para-hub__mom-form-col--dl"
              type="date"
              value={item.deadline}
              onChange={(e) => updateAction(i, "deadline", e.target.value)}
            />
            {actionItems.length > 1 && (
              <button
                type="button"
                className="para-hub__mom-form-remove-btn"
                onClick={() => removeAction(i)}
                title="Hapus"
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="para-hub__mom-form-actions">
        <button type="button" className="para-hub__mom-form-cancel-btn" onClick={onCancel}>
          Batal
        </button>
        <button type="button" className="para-hub__mom-form-submit-btn" onClick={handleSubmit}>
          ✓ Buat MOM
        </button>
      </div>
    </div>
  );
}
