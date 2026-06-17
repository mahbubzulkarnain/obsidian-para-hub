import * as http from "http";
import type PARAHubPlugin from "../main";

interface SSEClient {
  id: string;
  res: http.ServerResponse;
}

function randomId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export class MCPServer {
  private server: http.Server;
  private clients: Map<string, SSEClient> = new Map();
  private plugin: PARAHubPlugin;
  private port: number;

  constructor(plugin: PARAHubPlugin, port: number) {
    this.plugin = plugin;
    this.port = port;
    this.server = http.createServer(this.handle.bind(this));
    this.server.on("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "EADDRINUSE") {
        console.error(`[PARA Hub MCP] Port ${port} sudah digunakan.`);
      }
    });
    this.server.listen(port, "127.0.0.1");
  }

  stop() {
    for (const c of this.clients.values()) {
      try { c.res.end(); } catch {}
    }
    this.clients.clear();
    this.server.close();
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");

    if (req.method === "OPTIONS") { res.writeHead(200); res.end(); return; }

    const path = req.url?.split("?")[0];

    if (path === "/sse" && req.method === "GET") {
      this.handleSSE(req, res);
    } else if (path === "/messages" && req.method === "POST") {
      this.handleMessages(req, res);
    } else if (path === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "para-hub" }));
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  }

  private handleSSE(req: http.IncomingMessage, res: http.ServerResponse) {
    const sessionId = randomId();
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    });

    this.clients.set(sessionId, { id: sessionId, res });

    // kirim endpoint URL ke client
    res.write(`event: endpoint\ndata: http://127.0.0.1:${this.port}/messages?sessionId=${sessionId}\n\n`);

    // keepalive ping tiap 15 detik
    const ping = setInterval(() => {
      try { res.write(": ping\n\n"); } catch { clearInterval(ping); }
    }, 15000);

    req.on("close", () => {
      clearInterval(ping);
      this.clients.delete(sessionId);
    });
  }

  private handleMessages(req: http.IncomingMessage, res: http.ServerResponse) {
    const sessionId = new URLSearchParams(req.url?.split("?")[1] ?? "").get("sessionId") ?? "";
    const client = this.clients.get(sessionId);

    let body = "";
    req.on("data", (chunk: Buffer) => { body += chunk.toString(); });
    req.on("end", async () => {
      res.writeHead(202);
      res.end();
      if (!body) return;
      try {
        const message = JSON.parse(body);
        const response = await this.handleRPC(message);
        if (response && client) {
          try { client.res.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`); } catch {}
        }
      } catch (e) {
        console.error("[PARA Hub MCP] Error:", e);
      }
    });
  }

  private async handleRPC(msg: { id?: string | number; method: string; params?: Record<string, unknown> }): Promise<unknown> {
    const { id, method, params = {} } = msg;

    try {
      let result: unknown;

      switch (method) {
        case "initialize":
          result = {
            protocolVersion: "2024-11-05",
            capabilities: { tools: {} },
            serverInfo: { name: "para-hub", version: "0.1.0" },
          };
          break;

        case "notifications/initialized":
          return null;

        case "tools/list":
          result = { tools: this.toolsList() };
          break;

        case "tools/call": {
          const { name, arguments: args = {} } = params as { name: string; arguments?: Record<string, unknown> };
          result = await this.callTool(name, args);
          break;
        }

        default:
          return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
      }

      return { jsonrpc: "2.0", id, result };
    } catch (e) {
      return { jsonrpc: "2.0", id, error: { code: -32603, message: String(e) } };
    }
  }

  private toolsList() {
    return [
      {
        name: "list_projects",
        description: "List semua PARA project beserta status dan jumlah task aktif.",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "get_project_tasks",
        description: "Dapatkan semua task untuk satu project tertentu.",
        inputSchema: {
          type: "object",
          properties: {
            project_name: { type: "string", description: "Nama project (case-insensitive)" },
          },
          required: ["project_name"],
        },
      },
      {
        name: "create_task",
        description: "Buat task baru di dalam sebuah project.",
        inputSchema: {
          type: "object",
          properties: {
            project_name: { type: "string" },
            text: { type: "string", description: "Teks task" },
            status: { type: "string", description: "Status awal (default: todo). Bisa: in-progress, in-review, testing, dll." },
          },
          required: ["project_name", "text"],
        },
      },
      {
        name: "get_summary",
        description: "Dapatkan ringkasan seluruh vault: project, task aktif, blocked, dan inbox.",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "create_mom",
        description: "Buat dokumen Minutes of Meeting (MOM) untuk sebuah project.",
        inputSchema: {
          type: "object",
          properties: {
            project_name: { type: "string" },
            title: { type: "string", description: "Judul meeting (opsional)" },
          },
          required: ["project_name"],
        },
      },
      {
        name: "list_areas",
        description: "Tampilkan daftar folder dan file di folder Areas (02 Areas).",
        inputSchema: { type: "object", properties: {} },
      },
      {
        name: "list_resources",
        description: "Tampilkan daftar folder dan file di folder Resources (03 Resources).",
        inputSchema: { type: "object", properties: {} },
      },
    ];
  }

  private async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    const text = (t: string) => ({ content: [{ type: "text", text: t }] });

    const findProject = async (projectName: unknown) => {
      const projects = await this.plugin.loadProjects();
      const found = projects.find((p) => p.name.toLowerCase() === String(projectName ?? "").toLowerCase());
      return { projects, found };
    };

    switch (name) {
      case "list_projects": {
        const projects = await this.plugin.loadProjects();
        if (projects.length === 0) return text("Tidak ada project.");
        const allTasks = await this.plugin.loadAllTasks();
        const lines = projects.map((p) => {
          const active = allTasks.filter((t) => t.project === p.name && !["done", "cancelled"].includes(t.status)).length;
          return `- **${p.name}** [${p.status}] — ${active} task aktif`;
        });
        return text(`## Projects (${projects.length})\n\n${lines.join("\n")}`);
      }

      case "get_project_tasks": {
        const { found } = await findProject(args.project_name);
        if (!found) return text(`Project "${args.project_name}" tidak ditemukan.`);
        const tasks = await this.plugin.loadTasks(found.path);
        const statuses = this.plugin.settings.taskStatuses;
        if (tasks.length === 0) return text(`Project **${found.name}** belum memiliki task.`);
        const lines = tasks.map((t) => {
          const s = statuses.find((s) => s.id === t.status);
          const assignees = t.assignees?.length ? ` 👤 ${t.assignees.join(", ")}` : "";
          const blocked = t.blockedBy ? ` ⬅ ${t.blockedBy}` : "";
          return `- ${s?.icon ?? "○"} ${t.title}${assignees}${blocked}`;
        });
        return text(`## ${found.name}\n\n${lines.join("\n")}`);
      }

      case "create_task": {
        const { found } = await findProject(args.project_name);
        if (!found) return text(`Project "${args.project_name}" tidak ditemukan.`);
        await this.plugin.createTask(found.path, String(args.text), args.status as string | undefined);
        return text(`✓ Task "${args.text}" dibuat di project **${found.name}**.`);
      }

      case "get_summary": {
        const projects = await this.plugin.loadProjects();
        const allTasks = await this.plugin.loadAllTasks();
        const active = allTasks.filter((t) => !["done", "cancelled"].includes(t.status));
        const done = allTasks.filter((t) => t.status === "done");
        const blocked = allTasks.filter((t) => t.blockedBy);
        const inbox = await this.plugin.loadInboxFiles();
        const lines = [
          "## PARA Hub Summary",
          `- 📁 Projects: ${projects.filter((p) => p.status === "active").length} aktif / ${projects.length} total`,
          `- ✅ Tasks: ${active.length} aktif · ${done.length} selesai · ${blocked.length} blocked`,
          `- 📥 Inbox: ${inbox.length} file`,
          "",
          "### Per Project:",
          ...projects.map((p) => {
            const pt = allTasks.filter((t) => t.project === p.name);
            const pa = pt.filter((t) => !["done", "cancelled"].includes(t.status));
            const pb = pt.filter((t) => t.blockedBy);
            return `- **${p.name}**: ${pa.length} aktif${pb.length ? ` · ${pb.length} blocked` : ""} / ${pt.length} total`;
          }),
        ];
        return text(lines.join("\n"));
      }

      case "create_mom": {
        const { found } = await findProject(args.project_name);
        if (!found) return text(`Project "${args.project_name}" tidak ditemukan.`);
        await this.plugin.createMOM(found.path, args.title as string | undefined);
        return text(`✓ MOM dibuat di project **${found.name}**.`);
      }

      case "list_areas": {
        const entries = await this.plugin.loadFolderContents(this.plugin.settings.areasFolder);
        if (entries.length === 0) return text("Folder Areas kosong.");
        const lines = entries.map((e) => e.isFolder ? `📁 ${e.name} (${e.childCount ?? 0} catatan)` : `📄 ${e.name}`);
        return text(`## Areas\n\n${lines.join("\n")}`);
      }

      case "list_resources": {
        const entries = await this.plugin.loadFolderContents(this.plugin.settings.resourcesFolder);
        if (entries.length === 0) return text("Folder Resources kosong.");
        const lines = entries.map((e) => e.isFolder ? `📁 ${e.name} (${e.childCount ?? 0} catatan)` : `📄 ${e.name}`);
        return text(`## Resources\n\n${lines.join("\n")}`);
      }

      default:
        throw new Error(`Tool tidak dikenal: ${name}`);
    }
  }
}
