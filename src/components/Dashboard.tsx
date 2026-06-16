import { useState, useEffect } from "react";
import type PARAHubPlugin from "../main";
import type { PARAProject } from "../types";

interface DashboardProps {
  plugin: PARAHubPlugin;
}

export function Dashboard({ plugin }: DashboardProps) {
  const [projects, setProjects] = useState<PARAProject[]>([]);

  useEffect(() => {
    plugin.loadProjects().then(setProjects);
  }, []);

  return (
    <div className="para-hub">
      <div className="para-hub__header">
        <h1>PARA Hub</h1>
        <button
          className="para-hub__new-project"
          onClick={() => plugin.createProject()}
        >
          + New Project
        </button>
      </div>

      <div className="para-hub__projects">
        {projects.length === 0 ? (
          <div className="para-hub__empty">
            <p>Belum ada project. Klik "+ New Project" untuk mulai.</p>
          </div>
        ) : (
          projects.map((project) => (
            <div key={project.path} className="para-hub__project-card">
              <div className="para-hub__project-name">{project.name}</div>
              <div className={`para-hub__project-status para-hub__project-status--${project.status}`}>
                {project.status}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
