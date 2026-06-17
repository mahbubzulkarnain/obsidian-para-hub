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
import { TaskEditModal } from "./TaskEditModal";
import { getAvatarColor, getInitials } from "../utils";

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
        <div className="para-hub__kanban-card-text">{task.text}</div>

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
      <div className="para-hub__kanban-drop-placeholder-text">{task.text}</div>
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

function KanbanColumn({
  status,
  tasks,
  memberMap,
  onAddTask,
  onEditTask,
  onDeleteTask,
  draggingTask,
  isDropTarget,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const startAdding = () => {
    setAdding(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const cancel = () => {
    setAdding(false);
    setText("");
  };

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed) { cancel(); return; }
    setText("");
    setAdding(false);
    await onAddTask(status.id, trimmed);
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
        {adding ? (
          <div className="para-hub__kanban-add-form">
            <input
              ref={inputRef}
              className="para-hub__kanban-add-input"
              type="text"
              placeholder="Nama task..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
                if (e.key === "Escape") cancel();
              }}
            />
            <div className="para-hub__kanban-add-actions">
              <button type="button" className="para-hub__kanban-add-confirm" onClick={submit}>
                Tambah
              </button>
              <button type="button" className="para-hub__kanban-add-cancel" onClick={cancel}>
                ✕
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="para-hub__kanban-add-btn" onClick={startAdding}>
            + Tambah task
          </button>
        )}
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
    new TaskEditModal(plugin.app, task, plugin, project, refresh).open();
  };

  const handleDeleteTask = async (task: PARATask) => {
    if (confirm(`Delete task "${task.text}"?`)) {
      await plugin.deleteTask(task);
      await refresh();
    }
  };

  const draggingTask = draggingId ? (tasks.find((t) => t.id === draggingId) ?? null) : null;

  return (
    <div className="para-hub__kanban-wrapper">
      <div className="para-hub__kanban-project-title">{project.name}</div>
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
              tasks={tasks.filter((t) => t.status === status.id)}
              memberMap={memberMap}
              onAddTask={handleAddTask}
              onEditTask={handleEditTask}
              onDeleteTask={handleDeleteTask}
              draggingTask={draggingTask}
              isDropTarget={overColumnId === status.id}
            />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
