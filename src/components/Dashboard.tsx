import { useEffect, useMemo, useRef, useState } from "react";
import type PARAHubPlugin from "../main";
import type { DashboardTab, PARAProject } from "../types";
import { CalendarView } from "./CalendarView";
import { CRView } from "./CRView";
import { FolderView } from "./FolderView";
import { InboxTriage } from "./InboxTriage";
import { KanbanBoard } from "./KanbanBoard";
import { PeopleView } from "./PeopleView";
import { ProjectView } from "./ProjectView";
import { WeeklyReview } from "./WeeklyReview";

interface DashboardProps {
  readonly plugin: PARAHubPlugin;
}

const TAB_LABELS: Record<DashboardTab, string> = {
  projects: "Projects",
  kanban: "Kanban",
  calendar: "Calendar",
  areas: "Areas",
  resources: "Resources",
  inbox: "Inbox",
  review: "Review",
  people: "People",
  changes: "Changes",
};

export function Dashboard({ plugin }: DashboardProps) {
  const [tab, setTab] = useState<DashboardTab>("projects");
  const [projects, setProjects] = useState<PARAProject[]>([]);
  const [selected, setSelected] = useState<PARAProject | null>(null);
  const [inboxCount, setInboxCount] = useState(0);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const loadProjects = async () => {
    const loaded = await plugin.loadProjects();
    setProjects(loaded);
    return loaded;
  };

  useEffect(() => {
    loadProjects().then((loaded) => {
      if (loaded.length > 0) setSelected(loaded[0]);
    });
    plugin.loadInboxFiles().then((f) => setInboxCount(f.length));
  }, []);

  // Auto-select first project when projects load and nothing is selected
  useEffect(() => {
    if (!selected && projects.length > 0) setSelected(projects[0]);
  }, [projects, selected]);

  const handleNewProject = () => {
    plugin.createProject(async () => {
      const loaded = await loadProjects();
      if (loaded.length > 0) setSelected(loaded[loaded.length - 1]);
    });
  };

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? projects.filter((p) => p.name.toLowerCase().includes(q)) : projects;
  }, [projects, search]);

  const showSidebar = tab === "projects" || tab === "kanban";
  const isFullWidth = !showSidebar;

  const renderMain = () => {
    if (tab === "calendar") return <CalendarView plugin={plugin} />;
    if (tab === "inbox") return <InboxTriage plugin={plugin} />;
    if (tab === "review") return <WeeklyReview plugin={plugin} onNavigate={setTab} />;
    if (tab === "people") return <PeopleView plugin={plugin} />;
    if (tab === "changes") return <CRView plugin={plugin} />;
    if (tab === "areas") return (
      <FolderView plugin={plugin} rootPath={plugin.settings.areasFolder} title="Areas" />
    );
    if (tab === "resources") return (
      <FolderView plugin={plugin} rootPath={plugin.settings.resourcesFolder} title="Resources" />
    );
    if (!selected) {
      return <div className="para-hub__empty">Pilih project di sidebar.</div>;
    }
    if (tab === "kanban") return <KanbanBoard plugin={plugin} project={selected} />;
    return <ProjectView plugin={plugin} project={selected} />;
  };

  return (
    <div className="para-hub">
      {/* Header */}
      <div className="para-hub__header">
        <h1 className="para-hub__title">PARA Hub</h1>

        <nav className="para-hub__nav">
          {(Object.keys(TAB_LABELS) as DashboardTab[]).map((t) => (
            <button
              key={t}
              type="button"
              className={`para-hub__nav-btn${tab === t ? " para-hub__nav-btn--active" : ""}`}
              onClick={() => setTab(t)}
            >
              {TAB_LABELS[t]}
              {t === "inbox" && inboxCount > 0 && (
                <span className="para-hub__nav-badge">{inboxCount}</span>
              )}
            </button>
          ))}
        </nav>

        {showSidebar && (
          <button type="button" className="para-hub__new-project" onClick={handleNewProject}>
            + New Project
          </button>
        )}
      </div>

      {/* Content */}
      <div className="para-hub__content">
        {showSidebar && (
          <div className="para-hub__sidebar">
            {projects.length > 0 && (
              <div className="para-hub__sidebar-search">
                <span className="para-hub__sidebar-search-icon">⌕</span>
                <input
                  ref={searchRef}
                  className="para-hub__sidebar-search-input"
                  type="text"
                  placeholder="Cari project..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearch("");
                    if (e.key === "Enter" && filteredProjects.length > 0) {
                      setSelected(filteredProjects[0]);
                      searchRef.current?.blur();
                    }
                  }}
                />
                {search && (
                  <button
                    type="button"
                    className="para-hub__sidebar-search-clear"
                    onClick={() => { setSearch(""); searchRef.current?.focus(); }}
                  >
                    ✕
                  </button>
                )}
              </div>
            )}

            {projects.length === 0 ? (
              <div className="para-hub__empty">Belum ada project.</div>
            ) : filteredProjects.length === 0 ? (
              <div className="para-hub__sidebar-no-result">Tidak ada project "{search}"</div>
            ) : (
              filteredProjects.map((project) => (
                <div
                  key={project.path}
                  className={`para-hub__project-card${selected?.path === project.path ? " para-hub__project-card--active" : ""}`}
                  onClick={() => setSelected(project)}
                >
                  <div className="para-hub__project-name">{project.name}</div>
                  <div className={`para-hub__project-status para-hub__project-status--${project.status}`}>
                    {project.status}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        <div className={`para-hub__main${isFullWidth ? " para-hub__main--full" : ""}`}>
          {renderMain()}
        </div>
      </div>
    </div>
  );
}
