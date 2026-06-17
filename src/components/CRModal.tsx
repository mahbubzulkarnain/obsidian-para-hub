import { Modal, App } from "obsidian";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type PARAHubPlugin from "../main";
import type { ChangeRequest } from "../types";

interface CRModalProps {
  plugin: PARAHubPlugin;
  cr?: ChangeRequest;
  onComplete: () => void;
  currentUser: string;
}

type Tab = "details" | "impact" | "implementation" | "approval";

function CRModalForm({ plugin, cr, onComplete, currentUser }: CRModalProps) {
  const [tab, setTab] = useState<Tab>("details");
  const [title, setTitle] = useState(cr?.title || "");
  const [priority, setPriority] = useState(cr?.priority || "medium");
  const [owner, setOwner] = useState(cr?.owner || "");
  const [proposedStartDate, setProposedStartDate] = useState(cr?.proposedStartDate || "");
  const [businessJustification, setBusinessJustification] = useState(cr?.businessJustification || "");
  const [impact, setImpact] = useState(cr?.impact || "medium");
  const [affectedSystems, setAffectedSystems] = useState((cr?.affectedSystems || []).join(", "));
  const [risk, setRisk] = useState(cr?.risk || "");
  const [downtime, setDowntime] = useState(cr?.downtime || "");
  const [implementationPlan, setImplementationPlan] = useState(cr?.implementationPlan || "");
  const [rollbackPlan, setRollbackPlan] = useState(cr?.rollbackPlan || "");
  const [approvalComments, setApprovalComments] = useState(cr?.approvalComments || "");
  const [loading, setLoading] = useState(false);

  const mode = cr ? "edit" : "create";
  const members = plugin.settings.teamMembers;

  const handleSave = async () => {
    if (!title.trim()) {
      alert("Title is required");
      return;
    }
    if (!owner) {
      alert("Owner is required");
      return;
    }

    setLoading(true);
    try {
      if (mode === "create") {
        const filePath = await plugin.createChangeRequest(title, currentUser, owner);
        const newCR: ChangeRequest = {
          id: `CR-${Date.now().toString(36).toUpperCase()}`,
          title,
          status: "draft",
          priority,
          impact,
          requester: currentUser,
          owner,
          createdAt: new Date().toISOString().split("T")[0],
          proposedStartDate: proposedStartDate || undefined,
          businessJustification,
          affectedSystems: affectedSystems ? affectedSystems.split(",").map((s) => s.trim()) : undefined,
          risk: risk || undefined,
          downtime: downtime || undefined,
          implementationPlan: implementationPlan || undefined,
          rollbackPlan: rollbackPlan || undefined,
          approvalStatus: "pending",
          filePath,
          updatedAt: new Date().toISOString().split("T")[0],
        };
        await plugin.updateChangeRequest(newCR, newCR);
      } else if (cr) {
        const updated: ChangeRequest = {
          ...cr,
          title,
          priority,
          impact,
          owner,
          proposedStartDate: proposedStartDate || undefined,
          businessJustification,
          affectedSystems: affectedSystems ? affectedSystems.split(",").map((s) => s.trim()) : undefined,
          risk: risk || undefined,
          downtime: downtime || undefined,
          implementationPlan: implementationPlan || undefined,
          rollbackPlan: rollbackPlan || undefined,
          approvalComments: approvalComments || undefined,
        };
        await plugin.updateChangeRequest(cr, updated);
      }
      onComplete();
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!cr) return;
    setLoading(true);
    try {
      await plugin.approveChangeRequest(cr, currentUser, approvalComments);
      onComplete();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="para-hub__cr-modal">
      <div className="para-hub__cr-modal-header">
        <h2>{mode === "create" ? "➕ New Change Request" : `✏️ Edit ${cr?.id}`}</h2>
      </div>

      <div className="para-hub__cr-modal-tabs">
        {(["details", "impact", "implementation", "approval"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`para-hub__cr-modal-tab ${tab === t ? "para-hub__cr-modal-tab--active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t === "details" && "📋"}
            {t === "impact" && "📊"}
            {t === "implementation" && "🔧"}
            {t === "approval" && "✓"}
          </button>
        ))}
      </div>

      <div className="para-hub__cr-modal-content">
        {/* Details Tab */}
        {tab === "details" && (
          <>
            <div className="para-hub__cr-modal-field">
              <label>Title *</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="para-hub__cr-modal-input" placeholder="What is changing?" disabled={loading} />
            </div>

            <div className="para-hub__cr-modal-row">
              <div className="para-hub__cr-modal-field">
                <label>Owner *</label>
                <select value={owner} onChange={(e) => setOwner(e.target.value)} className="para-hub__cr-modal-select" disabled={loading}>
                  <option value="">Select owner...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="para-hub__cr-modal-field">
                <label>Priority</label>
                <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="para-hub__cr-modal-select" disabled={loading}>
                  <option value="low">🟢 Low</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="high">🔴 High</option>
                  <option value="critical">🔥 Critical</option>
                </select>
              </div>
            </div>

            <div className="para-hub__cr-modal-field">
              <label>Business Justification</label>
              <textarea value={businessJustification} onChange={(e) => setBusinessJustification(e.target.value)} className="para-hub__cr-modal-textarea" rows={5} placeholder="Why is this change needed?" disabled={loading} />
            </div>

            <div className="para-hub__cr-modal-field">
              <label>Proposed Start Date</label>
              <input type="date" value={proposedStartDate} onChange={(e) => setProposedStartDate(e.target.value)} className="para-hub__cr-modal-input" disabled={loading} />
            </div>
          </>
        )}

        {/* Impact Tab */}
        {tab === "impact" && (
          <>
            <div className="para-hub__cr-modal-row">
              <div className="para-hub__cr-modal-field">
                <label>Impact Level</label>
                <select value={impact} onChange={(e) => setImpact(e.target.value as any)} className="para-hub__cr-modal-select" disabled={loading}>
                  <option value="low">🟢 Low</option>
                  <option value="medium">🟡 Medium</option>
                  <option value="high">🔴 High</option>
                  <option value="critical">🔥 Critical</option>
                </select>
              </div>

              <div className="para-hub__cr-modal-field">
                <label>Downtime (minutes)</label>
                <input type="text" value={downtime} onChange={(e) => setDowntime(e.target.value)} className="para-hub__cr-modal-input" placeholder="0 for zero-downtime" disabled={loading} />
              </div>
            </div>

            <div className="para-hub__cr-modal-field">
              <label>Affected Systems (comma-separated)</label>
              <input type="text" value={affectedSystems} onChange={(e) => setAffectedSystems(e.target.value)} className="para-hub__cr-modal-input" placeholder="Auth, API, Database, UI" disabled={loading} />
            </div>

            <div className="para-hub__cr-modal-field">
              <label>Risk Assessment</label>
              <textarea value={risk} onChange={(e) => setRisk(e.target.value)} className="para-hub__cr-modal-textarea" rows={4} placeholder="What could go wrong?" disabled={loading} />
            </div>
          </>
        )}

        {/* Implementation Tab */}
        {tab === "implementation" && (
          <>
            <div className="para-hub__cr-modal-field">
              <label>Implementation Plan</label>
              <textarea value={implementationPlan} onChange={(e) => setImplementationPlan(e.target.value)} className="para-hub__cr-modal-textarea" rows={5} placeholder="Step-by-step plan..." disabled={loading} />
            </div>

            <div className="para-hub__cr-modal-field">
              <label>Rollback Plan</label>
              <textarea value={rollbackPlan} onChange={(e) => setRollbackPlan(e.target.value)} className="para-hub__cr-modal-textarea" rows={4} placeholder="How to revert if it fails..." disabled={loading} />
            </div>
          </>
        )}

        {/* Approval Tab */}
        {tab === "approval" && (
          <>
            {mode === "edit" && (
              <>
                <div className="para-hub__cr-modal-field">
                  <label>Approval Comments</label>
                  <textarea value={approvalComments} onChange={(e) => setApprovalComments(e.target.value)} className="para-hub__cr-modal-textarea" rows={4} placeholder="Add approval or rejection comments..." disabled={loading} />
                </div>

                <div className="para-hub__cr-modal-info">
                  <p>📝 Current Status: <strong>{cr?.status}</strong></p>
                  <p>👤 Requester: <strong>{members.find((m) => m.id === cr?.requester)?.name || cr?.requester}</strong></p>
                  <p>🔔 Approval: <strong>{cr?.approvalStatus}</strong></p>
                  {cr?.approvedAt && <p>✓ Approved: <strong>{cr.approvedAt}</strong></p>}
                </div>
              </>
            )}
            {mode === "create" && <div className="para-hub__cr-modal-info">CRs require approval before implementation. Submit when ready for review.</div>}
          </>
        )}
      </div>

      <div className="para-hub__cr-modal-actions">
        {mode === "create" && (
          <button type="button" className="para-hub__cr-modal-submit" onClick={handleSave} disabled={loading || !title.trim()}>
            {loading ? "⏳ Creating..." : "✨ Create CR"}
          </button>
        )}
        {mode === "edit" && cr?.status === "draft" && (
          <button type="button" className="para-hub__cr-modal-submit" onClick={handleSave} disabled={loading || !title.trim()}>
            {loading ? "⏳ Saving..." : "💾 Save Changes"}
          </button>
        )}
        {mode === "edit" && cr?.status === "submitted" && cr?.approvalStatus === "pending" && (
          <button type="button" className="para-hub__cr-modal-approve" onClick={handleApprove} disabled={loading}>
            {loading ? "⏳ Approving..." : "✓ Approve"}
          </button>
        )}
      </div>
    </div>
  );
}

export class CRModal extends Modal {
  constructor(
    private plugin: PARAHubPlugin,
    private cr: ChangeRequest | undefined,
    private onComplete: () => void,
    private currentUser: string,
  ) {
    super(plugin.app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("para-hub__modal");
    contentEl.addClass("para-hub__cr-modal-container");

    const container = contentEl.createDiv();
    const root = createRoot(container);
    root.render(
      <CRModalForm
        plugin={this.plugin}
        cr={this.cr}
        onComplete={() => {
          this.onComplete();
          this.close();
        }}
        currentUser={this.currentUser}
      />,
    );
  }

  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
}
