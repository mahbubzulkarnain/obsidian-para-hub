import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATask, PARATaskStatus, TeamMember } from "../types";
import { TaskModal } from "./TaskModal";
import { getAvatarColor, getInitials } from "../utils";

type DueDateFilter = "all" | "overdue" | "today" | "this-week" | "next-week" | "this-month" | "no-due-date";

type SortField =
  | "default"
  | "due-asc" | "due-desc"
  | "priority-desc" | "priority-asc"
  | "title-asc" | "title-desc"
  | "label-asc"
  | "created-desc" | "created-asc"
  | "updated-desc" | "updated-asc";

const PRIORITY_ORDER: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

function matchesDueDateFilter(dueDate: string | undefined, filter: DueDateFilter): boolean {
  if (filter === "all") return true;
  if (filter === "no-due-date") return !dueDate;
  if (!dueDate) return false;

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate + "T00:00:00");

  if (filter === "overdue") return due < today;
  if (filter === "today") return due.getTime() === today.getTime();
  if (filter === "this-week") {
    const end = new Date(today); end.setDate(today.getDate() + (6 - today.getDay()));
    return due >= today && due <= end;
  }
  if (filter === "next-week") {
    const start = new Date(today); start.setDate(today.getDate() + (7 - today.getDay()));
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return due >= start && due <= end;
  }
  if (filter === "this-month") {
    return due.getMonth() === today.getMonth() && due.getFullYear() === today.getFullYear();
  }
  return true;
}

function sortTasks(tasks: PARATask[], sort: SortField): PARATask[] {
  if (sort === "default") return tasks;
  return [...tasks].sort((a, b) => {
    switch (sort) {
      case "due-asc":
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      case "due-desc":
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return b.dueDate.localeCompare(a.dueDate);
      case "priority-desc":
        return (PRIORITY_ORDER[b.priority ?? ""] ?? 0) - (PRIORITY_ORDER[a.priority ?? ""] ?? 0);
      case "priority-asc":
        return (PRIORITY_ORDER[a.priority ?? ""] ?? 0) - (PRIORITY_ORDER[b.priority ?? ""] ?? 0);
      case "title-asc":
        return a.title.localeCompare(b.title);
      case "title-desc":
        return b.title.localeCompare(a.title);
      case "label-asc": {
        const la = a.labels?.[0] ?? "";
        const lb = b.labels?.[0] ?? "";
        if (!la && !lb) return 0;
        if (!la) return 1;
        if (!lb) return -1;
        return la.localeCompare(lb);
      }
      case "created-desc":
        return b.createdAt.localeCompare(a.createdAt);
      case "created-asc":
        return a.createdAt.localeCompare(b.createdAt);
      case "updated-desc":
        return b.updatedAt.localeCompare(a.updatedAt);
      case "updated-asc":
        return a.updatedAt.localeCompare(b.updatedAt);
      default:
        return 0;
    }
  });
}

function Avatar({ member }: { member: TeamMember }) {
  return (
    <span
      className="para-hub__avatar para-hub__avatar--sm"
      style={{ background: getAvatarColor(member.id) }}
      title={`${member.name}${member.role ? ` · ${member.role}` : ""}`}
    >
      {member.avatar || getInitials(member.name)}
    </span>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

interface KanbanCardProps {
  readonly task: PARATask;
  readonly memberMap: Map<string, TeamMember>;
  readonly onEdit: (task: PARATask) => void;
  readonly onDelete: (task: PARATask) => void;
}

const STATUS_COLOR: Record<string, string> = {
  "todo": "#9ca3af",
  "in-progress": "#3b82f6",
  "in-review": "#f59e0b",
  "ready-for-testing": "#8b5cf6",
  "testing": "#8b5cf6",
  "on-hold": "#ef4444",
  "done": "#10b981",
  "cancelled": "#6b7280",
};

function KanbanCard({ task, memberMap, onEdit, onDelete }: KanbanCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });

  const assignees = (task.assignees ?? [])
    .map((id) => memberMap.get(id))
    .filter(Boolean) as TeamMember[];

  const style: React.CSSProperties | undefined = transform
    ? {
        transform: CSS.Transform.toString({
          ...transform,
          scaleX: isDragging ? 1.03 : 1,
          scaleY: isDragging ? 1.03 : 1,
        }),
        zIndex: isDragging ? 1000 : undefined,
        position: isDragging ? "relative" : undefined,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={[
        "para-hub__kanban-card",
        isDragging ? "para-hub__kanban-card--dragging" : "",
        task.blockedBy ? "para-hub__kanban-card--blocked" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Status bar */}
      <div
        className="para-hub__kanban-card-status-bar"
        style={{ backgroundColor: STATUS_COLOR[task.status] ?? "#9ca3af" }}
      />

      {/* Card content */}
      <div className="para-hub__kanban-card-content">
        <div className="para-hub__kanban-card-text">{task.title}</div>

        {/* Priority badge */}
        {task.priority && (
          <div className={`para-hub__kanban-card-priority para-hub__kanban-card-priority--${task.priority}`}>
            <span className="para-hub__kanban-card-priority-icon">
              {task.priority === "urgent" && "🔥"}
              {task.priority === "high" && "⚠️"}
              {task.priority === "medium" && "📌"}
              {task.priority === "low" && "✓"}
            </span>
            <span className="para-hub__kanban-card-priority-text">
              {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
            </span>
          </div>
        )}

        {/* Blocker badge */}
        {task.blockedBy && (
          <div className="para-hub__kanban-card-blocker">
            <span className="para-hub__kanban-card-blocker-icon">🔒</span>
            <span className="para-hub__kanban-card-blocker-text">{task.blockedBy}</span>
          </div>
        )}

        {/* Due date badge */}
        {task.dueDate && (
          <div className="para-hub__kanban-card-due-date">
            <span className="para-hub__kanban-card-due-icon">📅</span>
            <span>{task.dueDate}</span>
          </div>
        )}

        {/* Footer: assignees + actions */}
        <div className="para-hub__kanban-card-footer">
          <div className="para-hub__kanban-card-assignees">
            {assignees.slice(0, 3).map((m) => (
              <Avatar key={m.id} member={m} />
            ))}
            {assignees.length > 3 && (
              <span className="para-hub__avatar para-hub__avatar--sm para-hub__avatar--more">
                +{assignees.length - 3}
              </span>
            )}
          </div>
          <div className="para-hub__kanban-card-actions">
            <button
              type="button"
              className="para-hub__kanban-card-action-btn"
              onClick={(e) => { e.stopPropagation(); onEdit(task); }}
              title="Edit task"
            >
              ✎
            </button>
            <button
              type="button"
              className="para-hub__kanban-card-action-btn para-hub__kanban-card-action-delete"
              onClick={(e) => { e.stopPropagation(); onDelete(task); }}
              title="Delete task"
            >
              ✕
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Drop placeholder ─────────────────────────────────────────────────────────

function DropPlaceholder({ task }: { task: PARATask }) {
  return (
    <div className="para-hub__kanban-drop-placeholder">
      <div className="para-hub__kanban-drop-placeholder-text">{task.title}</div>
    </div>
  );
}

// ─── Column ───────────────────────────────────────────────────────────────────

interface KanbanColumnProps {
  readonly status: PARATaskStatus;
  readonly tasks: PARATask[];
  readonly memberMap: Map<string, TeamMember>;
  readonly onAddTask: (statusId: string, text: string) => Promise<void>;
  readonly onEditTask: (task: PARATask) => void;
  readonly onDeleteTask: (task: PARATask) => Promise<void>;
  readonly draggingTask: PARATask | null;
  readonly isDropTarget: boolean;
}

interface KanbanColumnLocalProps extends KanbanColumnProps {
  readonly plugin: PARAHubPlugin;
  readonly project: PARAProject;
  readonly onRefresh: () => Promise<void>;
}

function KanbanColumn({
  status,
  tasks,
  memberMap,
  onAddTask,
  onEditTask,
  onDeleteTask,
  plugin,
  project,
  draggingTask,
  isDropTarget,
  onRefresh,
}: KanbanColumnLocalProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });

  const openAddModal = () => {
    new TaskModal(plugin.app, plugin, project, status.id, undefined, onRefresh).open();
  };

  const showPlaceholder =
    isDropTarget && draggingTask && draggingTask.status !== status.id;

  return (
    <div
      ref={setNodeRef}
      className={[
        "para-hub__kanban-col",
        isOver ? "para-hub__kanban-col--over" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* Header */}
      <div className="para-hub__kanban-col-header">
        <span className="para-hub__kanban-col-icon">{status.icon}</span>
        <span className="para-hub__kanban-col-label">{status.label}</span>
        {tasks.length > 0 && (
          <span className="para-hub__kanban-col-count">{tasks.length}</span>
        )}
      </div>

      {/* Cards */}
      <div className="para-hub__kanban-cards">
        {tasks.map((task) => (
          <KanbanCard
            key={task.id}
            task={task}
            memberMap={memberMap}
            onEdit={onEditTask}
            onDelete={onDeleteTask}
          />
        ))}
        {showPlaceholder && <DropPlaceholder task={draggingTask!} />}
      </div>

      {/* Footer */}
      <div className="para-hub__kanban-col-footer">
        <button type="button" className="para-hub__kanban-add-btn" onClick={openAddModal}>
          + Tambah task
        </button>
      </div>
    </div>
  );
}

// ─── Board ────────────────────────────────────────────────────────────────────

interface KanbanBoardProps {
  readonly plugin: PARAHubPlugin;
  readonly project: PARAProject;
}

export function KanbanBoard({ plugin, project }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<PARATask[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAssignees, setFilterAssignees] = useState<string[]>([]);
  const [filterDueDate, setFilterDueDate] = useState<DueDateFilter>("all");
  const [filterBlocked, setFilterBlocked] = useState(false);
  const [sortField, setSortField] = useState<SortField>("default");

  const statuses = plugin.settings.taskStatuses;
  const members = plugin.settings.teamMembers;
  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const validStatusIds = useMemo(() => new Set(statuses.map((s) => s.id)), [statuses]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const refresh = useCallback(async () => {
    setTasks(await plugin.loadTasks(project.path));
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

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const overId = event.over?.id as string | null;
    setOverColumnId(overId && validStatusIds.has(overId) ? overId : null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const id = draggingId;
    setDraggingId(null);
    setOverColumnId(null);
    const { active, over } = event;
    if (!over || !id) return;
    const task = tasks.find((t) => t.id === active.id);
    const newStatusId = over.id as string;
    if (task && task.status !== newStatusId && validStatusIds.has(newStatusId)) {
      await plugin.updateTaskStatus(task, newStatusId);
      await refresh();
    }
  };

  const handleDragCancel = () => {
    setDraggingId(null);
    setOverColumnId(null);
  };

  const handleAddTask = async (statusId: string, text: string) => {
    await plugin.createTask(project.path, text, statusId);
    await refresh();
  };

  const handleEditTask = (task: PARATask) => {
    new TaskModal(plugin.app, plugin, project, undefined, task, refresh).open();
  };

  const handleDeleteTask = async (task: PARATask) => {
    if (confirm(`Delete task "${task.title}"?`)) {
      await plugin.deleteTask(task);
      await refresh();
    }
  };

  const draggingTask = draggingId ? (tasks.find((t) => t.id === draggingId) ?? null) : null;

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (searchQuery && !task.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (filterAssignees.length > 0 && !filterAssignees.some(id => task.assignees?.includes(id))) return false;
      if (!matchesDueDateFilter(task.dueDate, filterDueDate)) return false;
      if (filterBlocked && !task.blockedBy) return false;
      return true;
    });
  }, [tasks, searchQuery, filterAssignees, filterDueDate, filterBlocked]);

  const hasAnyFilter = searchQuery || filterAssignees.length > 0 || filterDueDate !== "all" || filterBlocked;
  const hasBlockedTasks = tasks.some(t => t.blockedBy);

  const displayTasks = useMemo(() => sortTasks(filteredTasks, sortField), [filteredTasks, sortField]);

  return (
    <div className="para-hub__kanban-wrapper">
      <div className="para-hub__kanban-project-title">{project.name}</div>

      {/* Filter Bar */}
      <div className="para-hub__kanban-filters">
        {/* Search */}
        <input
          type="text"
          className="para-hub__kanban-filter-search"
          placeholder="🔍 Cari task..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        {/* Sort */}
        <select
          className="para-hub__kanban-filter-select"
          value={sortField}
          onChange={(e) => setSortField(e.target.value as SortField)}
        >
          <option value="default">⇅ Default</option>
          <option value="due-asc">📅 Due Date ↑</option>
          <option value="due-desc">📅 Due Date ↓</option>
          <option value="priority-desc">🔥 Priority ↑</option>
          <option value="priority-asc">🔥 Priority ↓</option>
          <option value="title-asc">🔤 Judul A-Z</option>
          <option value="title-desc">🔤 Judul Z-A</option>
          <option value="label-asc">🏷️ Label A-Z</option>
          <option value="created-desc">🕐 Terbaru dibuat</option>
          <option value="created-asc">🕐 Terlama dibuat</option>
          <option value="updated-desc">✏️ Terbaru diubah</option>
          <option value="updated-asc">✏️ Terlama diubah</option>
        </select>

        {/* Due Date Filter */}
        <select
          className="para-hub__kanban-filter-select"
          value={filterDueDate}
          onChange={(e) => setFilterDueDate(e.target.value as DueDateFilter)}
        >
          <option value="all">📅 Semua due date</option>
          <option value="overdue">🔴 Overdue</option>
          <option value="today">📍 Hari ini</option>
          <option value="this-week">📆 Minggu ini</option>
          <option value="next-week">➡️ Minggu depan</option>
          <option value="this-month">📊 Bulan ini</option>
          <option value="no-due-date">❌ Tanpa due date</option>
        </select>

        {/* Assignee Filter */}
        {members.length > 0 && (
          <div className="para-hub__kanban-filter-assignees">
            {members.map((member) => (
              <button
                key={member.id}
                type="button"
                className={`para-hub__kanban-filter-avatar ${
                  filterAssignees.includes(member.id) ? "para-hub__kanban-filter-avatar--active" : ""
                }`}
                style={{ background: getAvatarColor(member.id) }}
                title={member.name}
                onClick={() => {
                  setFilterAssignees(prev =>
                    prev.includes(member.id)
                      ? prev.filter(id => id !== member.id)
                      : [...prev, member.id]
                  );
                }}
              >
                {member.avatar || getInitials(member.name)}
              </button>
            ))}
          </div>
        )}

        {/* Blocked Filter */}
        {hasBlockedTasks && (
          <button
            type="button"
            className={`para-hub__kanban-filter-btn ${filterBlocked ? "para-hub__kanban-filter-btn--active" : ""}`}
            onClick={() => setFilterBlocked(!filterBlocked)}
            title="Filter tasks with blockers"
          >
            🔒 Blocked
          </button>
        )}

        {/* Clear Button */}
        {hasAnyFilter && (
          <button
            type="button"
            className="para-hub__kanban-filter-clear"
            onClick={() => {
              setSearchQuery("");
              setFilterAssignees([]);
              setFilterDueDate("all");
              setFilterBlocked(false);
            }}
          >
            ✕ Clear
          </button>
        )}
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="para-hub__kanban">
          {statuses.map((status) => (
            <KanbanColumn
              key={status.id}
              status={status}
              tasks={displayTasks.filter((t) => t.status === status.id)}
              memberMap={memberMap}
              onAddTask={handleAddTask}
              onEditTask={handleEditTask}
              onDeleteTask={handleDeleteTask}
              plugin={plugin}
              project={project}
              draggingTask={draggingTask}
              isDropTarget={overColumnId === status.id}
              onRefresh={refresh}
            />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
