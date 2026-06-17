import { useCallback, useEffect, useMemo, useState } from "react";
import type PARAHubPlugin from "../main";
import type { ChangeRequest, TeamMember } from "../types";
import { getAvatarColor, getInitials } from "../utils";
import { CRModal } from "./CRModal";

interface CRViewProps {
  readonly plugin: PARAHubPlugin;
}

type ViewMode = "kanban" | "list";
type FilterStatus = "all" | "draft" | "submitted" | "approved" | "implementing" | "closed";

const STATUS_COLORS: Record<string, string> = {
  "draft": "#9ca3af",
  "submitted": "#f59e0b",
  "approved": "#10b981",
  "implementing": "#3b82f6",
  "closed": "#6b7280",
  "rejected": "#ef4444",
};

const STATUS_ICONS: Record<string, string> = {
  "draft": "📝",
  "submitted": "⏳",
  "approved": "✓",
  "implementing": "🔧",
  "closed": "✓",
  "rejected": "✕",
};

const IMPACT_COLORS: Record<string, string> = {
  "low": "#10b981",
  "medium": "#f59e0b",
  "high": "#ef4444",
  "critical": "#991b1b",
};

function CRCard({ cr, memberMap, onEdit }: { cr: ChangeRequest; memberMap: Map<string, TeamMember>; onEdit: (cr: ChangeRequest) => void }) {
  const owner = memberMap.get(cr.owner);
  const approver = cr.approver ? memberMap.get(cr.approver) : null;

  return (
    <div className="para-hub__cr-card" onClick={() => onEdit(cr)}>
      <div className="para-hub__cr-card-header">
        <div className="para-hub__cr-card-id">{cr.id}</div>
        <div className="para-hub__cr-card-status" style={{ backgroundColor: STATUS_COLORS[cr.status] }}>
          {STATUS_ICONS[cr.status]}
        </div>
      </div>

      <div className="para-hub__cr-card-title">{cr.title}</div>

      <div className="para-hub__cr-card-meta">
        <span className="para-hub__cr-card-priority" style={{ background: cr.priority === "critical" ? "#991b1b" : cr.priority === "high" ? "#ef4444" : cr.priority === "medium" ? "#f59e0b" : "#10b981" }}>
          {cr.priority}
        </span>
        <span className="para-hub__cr-card-impact" style={{ background: IMPACT_COLORS[cr.impact] }}>
          {cr.impact} impact
        </span>
      </div>

      <div className="para-hub__cr-card-people">
        {owner && (
          <span className="para-hub__avatar para-hub__avatar--sm" style={{ background: getAvatarColor(owner.id) }} title={owner.name}>
            {owner.avatar || getInitials(owner.name)}
          </span>
        )}
        {approver && (
          <span className="para-hub__avatar para-hub__avatar--sm" style={{ background: getAvatarColor(approver.id) }} title={approver.name}>
            {approver.avatar || getInitials(approver.name)}
          </span>
        )}
      </div>

      {cr.proposedStartDate && <div className="para-hub__cr-card-date">📅 {cr.proposedStartDate}</div>}
    </div>
  );
}

export function CRView({ plugin }: CRViewProps) {
  const [crs, setCRs] = useState<ChangeRequest[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("kanban");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [filterPriority, setFilterPriority] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const members = plugin.settings.teamMembers;
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const refresh = useCallback(async () => {
    setLoading(true);
    const allCRs = await plugin.loadChangeRequests();
    setCRs(allCRs);
    setLoading(false);
  }, [plugin]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const filteredCRs = useMemo(() => {
    return crs.filter((cr) => {
      if (filterStatus !== "all" && cr.status !== filterStatus) return false;
      if (filterPriority !== "all" && cr.priority !== filterPriority) return false;
      return true;
    });
  }, [crs, filterStatus, filterPriority]);

  const crsByStatus = useMemo(() => {
    const map = new Map<string, ChangeRequest[]>();
    const statuses = ["draft", "submitted", "approved", "implementing", "closed"];
    for (const status of statuses) {
      map.set(status, filteredCRs.filter((cr) => cr.status === status));
    }
    return map;
  }, [filteredCRs]);

  const handleCreateCR = () => {
    const currentUser = plugin.settings.teamMembers[0]?.id || "unknown";
    new CRModal(plugin, undefined, refresh, currentUser).open();
  };

  const handleEditCR = (cr: ChangeRequest) => {
    new CRModal(plugin, cr, refresh, cr.requester).open();
  };

  if (loading) return <div className="para-hub__empty">Loading change requests...</div>;

  return (
    <div className="para-hub__cr-view">
      {/* Header */}
      <div className="para-hub__cr-header">
        <div className="para-hub__cr-controls">
          <button className="para-hub__cr-add-btn" onClick={handleCreateCR}>
            ➕ New Change Request
          </button>

          <div className="para-hub__cr-view-mode">
            <button
              className={`para-hub__cr-view-btn ${viewMode === "kanban" ? "para-hub__cr-view-btn--active" : ""}`}
              onClick={() => setViewMode("kanban")}
            >
              📋 Kanban
            </button>
            <button
              className={`para-hub__cr-view-btn ${viewMode === "list" ? "para-hub__cr-view-btn--active" : ""}`}
              onClick={() => setViewMode("list")}
            >
              📄 List
            </button>
          </div>
        </div>

        <div className="para-hub__cr-filters">
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as FilterStatus)} className="para-hub__cr-filter">
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="implementing">Implementing</option>
            <option value="closed">Closed</option>
          </select>

          <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)} className="para-hub__cr-filter">
            <option value="all">All Priority</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      {/* Kanban View */}
      {viewMode === "kanban" && (
        <div className="para-hub__cr-kanban">
          {["draft", "submitted", "approved", "implementing", "closed"].map((status) => (
            <div key={status} className="para-hub__cr-column">
              <div className="para-hub__cr-column-header">
                <span className="para-hub__cr-column-icon">{STATUS_ICONS[status]}</span>
                <span className="para-hub__cr-column-label">{status.charAt(0).toUpperCase() + status.slice(1)}</span>
                <span className="para-hub__cr-column-count">{crsByStatus.get(status)?.length || 0}</span>
              </div>

              <div className="para-hub__cr-cards">
                {crsByStatus.get(status)?.map((cr) => (
                  <CRCard key={cr.id} cr={cr} memberMap={memberMap} onEdit={handleEditCR} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {viewMode === "list" && (
        <div className="para-hub__cr-list">
          <table className="para-hub__cr-table">
            <thead>
              <tr>
                <th>CR ID</th>
                <th>Title</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Impact</th>
                <th>Owner</th>
                <th>Approver</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filteredCRs.map((cr) => {
                const owner = memberMap.get(cr.owner);
                const approver = cr.approver ? memberMap.get(cr.approver) : null;
                return (
                  <tr key={cr.id} className="para-hub__cr-row" onClick={() => handleEditCR(cr)}>
                    <td className="para-hub__cr-id">{cr.id}</td>
                    <td className="para-hub__cr-title">{cr.title}</td>
                    <td>
                      <span style={{ background: STATUS_COLORS[cr.status] }} className="para-hub__cr-status-badge">
                        {STATUS_ICONS[cr.status]} {cr.status}
                      </span>
                    </td>
                    <td>{cr.priority}</td>
                    <td>
                      <span style={{ background: IMPACT_COLORS[cr.impact] }} className="para-hub__cr-impact-badge">
                        {cr.impact}
                      </span>
                    </td>
                    <td>{owner?.name || cr.owner}</td>
                    <td>{approver?.name || "-"}</td>
                    <td className="para-hub__cr-date">{cr.proposedStartDate || cr.createdAt}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredCRs.length === 0 && <div className="para-hub__empty">No change requests found.</div>}
        </div>
      )}
    </div>
  );
}
