import { useCallback, useEffect, useMemo, useState } from "react";
import type PARAHubPlugin from "../main";
import type { PARAProject, PARATask } from "../types";
import { TaskModal } from "./TaskModal";
import { getPriorityEmoji, getPriorityLabel } from "../utils";

const MONTH_NAMES = [
  "Januari","Februari","Maret","April","Mei","Juni",
  "Juli","Agustus","September","Oktober","November","Desember",
];
const DOW_LABELS = ["Sen","Sel","Rab","Kam","Jum","Sab","Min"];

function toDateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

function buildCalendarDays(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  // Convert Sunday-first (0) to Monday-first (0=Mon)
  const startDow = (firstDay.getDay() + 6) % 7;
  const days: (Date | null)[] = Array(startDow).fill(null);
  for (let d = 1; d <= lastDay.getDate(); d++) days.push(new Date(year, month, d));
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

// ─── Status color ─────────────────────────────────────────────────────────────

const STATUS_DOT_CLASS: Record<string, string> = {
  "todo":               "para-hub__cal-dot--todo",
  "in-progress":        "para-hub__cal-dot--progress",
  "in-review":          "para-hub__cal-dot--review",
  "ready-for-testing":  "para-hub__cal-dot--testing",
  "testing":            "para-hub__cal-dot--testing",
  "on-hold":            "para-hub__cal-dot--hold",
  "done":               "para-hub__cal-dot--done",
  "cancelled":          "para-hub__cal-dot--cancelled",
};

function statusDotClass(statusId: string): string {
  return STATUS_DOT_CLASS[statusId] ?? "para-hub__cal-dot--todo";
}

// ─── Day Cell ─────────────────────────────────────────────────────────────────

interface DayCellProps {
  date: Date;
  tasks: PARATask[];
  isToday: boolean;
  isSelected: boolean;
  onClick: () => void;
}

function DayCell({ date, tasks, isToday, isSelected, onClick }: DayCellProps) {
  const visible = tasks.slice(0, 3);
  const overflow = tasks.length - visible.length;

  return (
    <div
      className={[
        "para-hub__cal-cell",
        isToday ? "para-hub__cal-cell--today" : "",
        isSelected ? "para-hub__cal-cell--selected" : "",
      ].filter(Boolean).join(" ")}
      onClick={onClick}
    >
      <span className="para-hub__cal-cell-num">{date.getDate()}</span>
      {tasks.length > 0 && (
        <div className="para-hub__cal-cell-tasks">
          {visible.map((t) => (
            <span key={t.id} className={`para-hub__cal-chip ${statusDotClass(t.status)}`}>
              {t.title}
            </span>
          ))}
          {overflow > 0 && (
            <span className="para-hub__cal-chip para-hub__cal-chip--more">+{overflow} lagi</span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Day Panel ────────────────────────────────────────────────────────────────

interface DayPanelProps {
  dateStr: string;
  tasks: PARATask[];
  projectMap: Map<string, string>;
  statuses: Map<string, { icon: string; label: string }>;
  plugin: PARAHubPlugin;
  projects: PARAProject[];
  filterProject: string;
  onTaskUpdated: () => void;
}

type SortOption = "default" | "title-asc" | "title-desc" | "status" | "priority-desc" | "priority-asc";

function DayPanel({ dateStr, tasks, projectMap, statuses, plugin, projects, filterProject, onTaskUpdated }: DayPanelProps) {
  const [d, m, y] = (() => {
    const dt = new Date(dateStr + "T00:00:00");
    return [dt.getDate(), MONTH_NAMES[dt.getMonth()], dt.getFullYear()];
  })();

  const [sortBy, setSortBy] = useState<SortOption>("default");

  const PRIORITY_ORDER: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

  const sortedTasks = useMemo(() => {
    let sorted = [...tasks];
    switch (sortBy) {
      case "title-asc":
        sorted.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case "title-desc":
        sorted.sort((a, b) => b.title.localeCompare(a.title));
        break;
      case "priority-desc":
        sorted.sort((a, b) => (PRIORITY_ORDER[b.priority ?? ""] ?? 0) - (PRIORITY_ORDER[a.priority ?? ""] ?? 0));
        break;
      case "priority-asc":
        sorted.sort((a, b) => (PRIORITY_ORDER[a.priority ?? ""] ?? 0) - (PRIORITY_ORDER[b.priority ?? ""] ?? 0));
        break;
      case "status":
        const statusOrder = plugin.settings.taskStatuses.reduce((acc, s, i) => ({ ...acc, [s.id]: i }), {} as Record<string, number>);
        sorted.sort((a, b) => (statusOrder[a.status] ?? 999) - (statusOrder[b.status] ?? 999));
        break;
      default:
        break;
    }
    return sorted;
  }, [tasks, sortBy, plugin.settings.taskStatuses]);

  const editTask = (task: PARATask) => {
    const targetProject = projects.find(p => p.path === task.project);
    if (!targetProject) return;
    new TaskModal(plugin.app, plugin, targetProject, undefined, task, onTaskUpdated).open();
  };

  const clearDue = async (task: PARATask) => {
    await plugin.setTaskDueDate(task, undefined);
    onTaskUpdated();
  };

  const createTask = () => {
    const targetProject = filterProject === "all"
      ? projects[0]
      : projects.find(p => p.path === filterProject);

    if (!targetProject) return;

    new TaskModal(plugin.app, plugin, targetProject, undefined, undefined, onTaskUpdated).open();

    setTimeout(() => {
      const dueInput = document.querySelector('input[type="date"]') as HTMLInputElement;
      if (dueInput) {
        dueInput.value = dateStr;
        dueInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, 100);
  };

  return (
    <div className="para-hub__cal-panel">
      <div className="para-hub__cal-panel-header">
        <div>{d} {m} {y}</div>
        <button
          type="button"
          className="para-hub__cal-panel-create-btn"
          onClick={createTask}
          title="Buat task baru"
        >
          ➕
        </button>
      </div>

      {tasks.length === 0 ? (
        <div className="para-hub__cal-panel-empty">Tidak ada task untuk hari ini.</div>
      ) : (
        <>
          <div className="para-hub__cal-panel-sort">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="para-hub__cal-panel-sort-select"
            >
              <option value="default">Default</option>
              <option value="title-asc">Judul (A-Z)</option>
              <option value="title-desc">Judul (Z-A)</option>
              <option value="priority-desc">Priority (High)</option>
              <option value="priority-asc">Priority (Low)</option>
              <option value="status">Status</option>
            </select>
          </div>

          <ul className="para-hub__cal-panel-list">
            {sortedTasks.map((task) => {
              const st = statuses.get(task.status);
              const projName = projectMap.get(task.project) ?? task.project.split("/").pop() ?? "";
              const priorityEmoji = getPriorityEmoji(task.priority);
              const priorityLabel = getPriorityLabel(task.priority);
              return (
                <li key={task.id} className="para-hub__cal-panel-item">
                  <span className="para-hub__cal-panel-icon" title={st?.label}>{st?.icon ?? "○"}</span>
                  <div className="para-hub__cal-panel-body">
                    <button
                      type="button"
                      className="para-hub__cal-panel-text"
                      onClick={() => editTask(task)}
                      title="Edit task"
                    >
                      {task.title}
                    </button>
                    <div className="para-hub__cal-panel-meta">
                      <span className="para-hub__cal-panel-proj">{projName}</span>
                      {task.priority && (
                        <span className="para-hub__cal-panel-priority" title={priorityLabel}>
                          {priorityEmoji} {priorityLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="para-hub__cal-panel-clear"
                    onClick={() => clearDue(task)}
                    title="Hapus due date"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

// ─── Calendar View ────────────────────────────────────────────────────────────

interface CalendarViewProps {
  readonly plugin: PARAHubPlugin;
}

export function CalendarView({ plugin }: CalendarViewProps) {
  const todayStr = toDateStr(new Date());
  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [tasks, setTasks] = useState<PARATask[]>([]);
  const [projects, setProjects] = useState<PARAProject[]>([]);
  const [filterProject, setFilterProject] = useState("all");
  const [loading, setLoading] = useState(true);

  const statuses = useMemo(
    () => new Map(plugin.settings.taskStatuses.map((s) => [s.id, { icon: s.icon, label: s.label }])),
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [allTasks, allProjects] = await Promise.all([
      plugin.loadAllTasks(),
      plugin.loadProjects(),
    ]);
    setTasks(allTasks);
    setProjects(allProjects);
    setLoading(false);
  }, [plugin]);

  useEffect(() => { load(); }, [load]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.path, p.name])),
    [projects]
  );

  const filteredTasks = useMemo(
    () => filterProject === "all" ? tasks : tasks.filter((t) => t.project === filterProject),
    [tasks, filterProject]
  );

  const tasksByDate = useMemo(() => {
    const map = new Map<string, PARATask[]>();
    for (const task of filteredTasks) {
      if (!task.dueDate) continue;
      const bucket = map.get(task.dueDate) ?? [];
      bucket.push(task);
      map.set(task.dueDate, bucket);
    }
    return map;
  }, [filteredTasks]);

  const selectedTasks = useMemo(
    () => filteredTasks.filter((t) => t.dueDate === selectedDate),
    [filteredTasks, selectedDate]
  );

  const calendarDays = useMemo(
    () => buildCalendarDays(currentMonth.getFullYear(), currentMonth.getMonth()),
    [currentMonth]
  );

  const navigateMonth = (delta: number) => {
    setCurrentMonth((prev) => {
      const d = new Date(prev);
      d.setMonth(d.getMonth() + delta);
      return d;
    });
  };

  const goToday = () => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    setCurrentMonth(d);
    setSelectedDate(todayStr);
  };

  const withoutDue = filteredTasks.filter((t) => !t.dueDate);

  return (
    <div className="para-hub__cal">
      {/* Header */}
      <div className="para-hub__cal-header">
        <div className="para-hub__cal-nav">
          <button type="button" className="para-hub__cal-nav-btn" onClick={() => navigateMonth(-1)}>‹</button>
          <span className="para-hub__cal-month-label">
            {MONTH_NAMES[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </span>
          <button type="button" className="para-hub__cal-nav-btn" onClick={() => navigateMonth(1)}>›</button>
        </div>

        <button type="button" className="para-hub__cal-today-btn" onClick={goToday}>Hari ini</button>

        <select
          className="para-hub__cal-filter"
          value={filterProject}
          onChange={(e) => setFilterProject(e.target.value)}
        >
          <option value="all">Semua project</option>
          {projects.map((p) => (
            <option key={p.path} value={p.path}>{p.name}</option>
          ))}
        </select>

        {withoutDue.length > 0 && (
          <span className="para-hub__cal-no-due-hint">
            {withoutDue.length} task tanpa due date
          </span>
        )}
      </div>

      {loading ? (
        <div className="para-hub__empty">Memuat tasks...</div>
      ) : (
        <div className="para-hub__cal-body">
          {/* Calendar grid */}
          <div className="para-hub__cal-grid-wrap">
            <div className="para-hub__cal-dow-row">
              {DOW_LABELS.map((d) => (
                <div key={d} className="para-hub__cal-dow">{d}</div>
              ))}
            </div>
            <div className="para-hub__cal-grid">
              {calendarDays.map((date, i) =>
                date === null ? (
                  <div key={`empty-${i}`} className="para-hub__cal-cell para-hub__cal-cell--empty" />
                ) : (
                  <DayCell
                    key={toDateStr(date)}
                    date={date}
                    tasks={tasksByDate.get(toDateStr(date)) ?? []}
                    isToday={toDateStr(date) === todayStr}
                    isSelected={toDateStr(date) === selectedDate}
                    onClick={() => setSelectedDate(toDateStr(date))}
                  />
                )
              )}
            </div>
          </div>

          {/* Day panel */}
          <DayPanel
            dateStr={selectedDate}
            tasks={selectedTasks}
            projectMap={projectMap}
            statuses={statuses}
            plugin={plugin}
            projects={projects}
            filterProject={filterProject}
            onTaskUpdated={load}
          />
        </div>
      )}
    </div>
  );
}
