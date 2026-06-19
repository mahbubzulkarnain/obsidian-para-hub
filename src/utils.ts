import type { MOMFormData } from "./types";

export function buildTaskTemplate(customTemplate?: string): string {
  if (customTemplate) {
    return customTemplate;
  }

  const lines: string[] = [];
  lines.push("## Problem / Context");
  lines.push("Mengapa task ini ada? Apa dampak atau user pain point yang ingin diselesaikan?");
  lines.push("");

  lines.push("## Scope");
  lines.push("**In:** Apa yang termasuk dalam task ini");
  lines.push("**Out:** Apa yang TIDAK termasuk atau di-defer");
  lines.push("");

  lines.push("## Acceptance Criteria");
  lines.push("- [ ] Kriteria 1 yang terukur dan dapat diverifikasi");
  lines.push("- [ ] Kriteria 2");
  lines.push("- [ ] Kriteria 3");
  lines.push("");

  lines.push("## Approach / Notes");
  lines.push("Bagaimana cara menyelesaikan task ini? Ada pendekatan spesifik, library, atau gotchas yang perlu diperhatikan?");
  lines.push("");

  lines.push("## Checklist (jika task besar)");
  lines.push("- [ ] Subtask 1");
  lines.push("- [ ] Subtask 2");

  return lines.join("\n");
}

export function buildMOMMarkdown(data: MOMFormData): string {
  const lines: string[] = [];
  lines.push("---", `date: ${data.date}`, "type: mom", "---", "", `# MOM — ${data.title || "Meeting"}`, "");
  lines.push(`**Tanggal:** ${data.date}`, "");

  const parts = data.participants.filter((p) => p.name.trim());
  lines.push("**Peserta:**");
  lines.push("");
  if (parts.length) {
    lines.push("| Nama | Jabatan | Perusahaan |");
    lines.push("|------|---------|------------|");
    for (const p of parts) {
      lines.push(`| ${p.name.trim()} | ${p.role.trim() || "—"} | ${p.company.trim() || "—"} |`);
    }
  } else {
    lines.push("| Nama | Jabatan | Perusahaan |");
    lines.push("|------|---------|------------|");
    lines.push("| — | — | — |");
  }
  lines.push("");

  const agendaItems = data.agenda.filter(Boolean);
  lines.push("**Agenda:**");
  if (agendaItems.length) agendaItems.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
  else lines.push("1. —");
  lines.push("");

  lines.push("**Pembahasan:**");
  lines.push(data.discussion.trim() || "—");
  lines.push("");

  lines.push("**Keputusan:**");
  lines.push(data.decisions.trim() || "—");
  lines.push("");

  lines.push("**Action Items:**");
  const actions = data.actionItems.filter((a) => a.text.trim());
  if (actions.length) {
    for (const a of actions) {
      const pic = a.pic ? ` — PIC: ${a.pic}` : "";
      const dl = a.deadline ? ` — Deadline: ${a.deadline}` : " — Deadline: —";
      lines.push(`- [ ] ${a.text}${pic}${dl}`);
    }
  } else {
    lines.push("- [ ] ");
  }
  lines.push("");

  return lines.join("\n");
}

const AVATAR_COLORS = [
  "#4A90D9", "#7B68EE", "#3CB371", "#FF7F50",
  "#FF69B4", "#20B2AA", "#9370DB", "#D2691E",
];

export function getAvatarColor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) & 0x7fffffff;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function getPriorityEmoji(priority?: string): string {
  switch (priority) {
    case "urgent":
      return "🔥";
    case "high":
      return "🔴";
    case "low":
      return "🟢";
    case "medium":
    default:
      return "🟡";
  }
}

export function getPriorityLabel(priority?: string): string {
  switch (priority) {
    case "urgent":
      return "Urgent";
    case "high":
      return "High";
    case "low":
      return "Low";
    case "medium":
      return "Medium";
    default:
      return priority ?? "";
  }
}
