# PARA Hub

Plugin Obsidian untuk manajemen proyek berbasis metode **PARA** (Projects, Areas, Resources, Archives) — satu dashboard untuk membuat project, mengelola tasks, catatan, MOM, ide, dan resources, tanpa keluar dari vault.

## Fitur yang Sudah Ada

### Dashboard & Navigation

- **Dashboard full-screen** — 7 tab navigasi: Projects, Kanban, Areas, Resources, Inbox, Review, People
- **Buat project otomatis** — satu klik membuat folder structure lengkap beserta `_index.md`
- **Per-project workspace** — setiap project punya subfolder `Tasks/`, `Notes/`, `MOM/`, `Ideas/`, `Research/`, `Resources/`
- **Search project** — filter project berdasarkan nama secara real-time

### Task Management

- **Task list per project** — tambah, hapus, dan ubah status task langsung dari dashboard
- **8 status bawaan** — To Do, In Progress, In Review, Ready for Testing, Testing, On Hold, Done, Cancelled
- **Status kustom** — tambah status sendiri (mis. Staging, Deploy) via Settings; status bawaan tidak bisa dihapus
- **Task dependency** — tandai task sebagai "blocked by" task lain; chip blocker otomatis hijau jika task pemblokir selesai
- **Assign ke anggota tim** — pilih assignee dari daftar People; avatar muncul inline di task row
- **Due date & scheduled date** — setiap task bisa punya tanggal jatuh tempo dan tanggal terjadwal
- **Task descriptions dengan markdown** — deskripsi lengkap di markdown body dengan full formatting support (**bold**, *italic*, lists, code blocks, links, quotes, dll)
- **Editor markdown profesional** — live preview split-pane untuk editing deskripsi task dengan fitur formatting toolbar

### Kanban Board

- **Visualisasi per project** — kolom otomatis mengikuti status yang dikonfigurasi
- **Drag & drop** — pindahkan kartu antar kolom untuk ubah status (powered by @dnd-kit)
- **Assignee avatar** — avatar anggota tim tampil di setiap kartu
- **Filter bar komprehensif** — search task, filter by assignee(s), due date range (overdue, today, this week, next week, this month, no due date), dan task dengan blocker
- **12 opsi sorting** — urutkan task per kolom berdasarkan due date, priority, title, label, created date, atau updated date (ascending/descending)

### Calendar View

- **Kalender bulanan interaktif** — grid 7 hari menampilkan task berdasarkan due date
- **Task visualization** — setiap task ditampilkan dengan status icon dan warna status
- **Day panel sidebar** — klik tanggal untuk melihhat detail task di hari tersebut
- **Due date per task** — tambah/edit/hapus due date langsung dari task list
- **Per-project filtering** — tampilkan kalender untuk project tertentu atau semua project
- **Navigasi bulan** — prev/next/today buttons untuk navigasi bulan
- **Warna status task** — visual indicator untuk todo, progress, review, testing, hold, done, cancelled

### Inbox & Triage

- **Quick Capture** — modal cepat (`Ctrl+P → Quick Capture`) untuk catat ide ke inbox tanpa keluar dari konteks
- **Inbox Triage** — tab khusus untuk memproses file di folder Inbox: pindah ke project, area, resources, atau archive
- **Badge notifikasi** — jumlah file inbox muncul di tab nav

### Weekly Review

- **Statistik ringkas** — total project aktif, task aktif, task selesai, task blocked, dan jumlah inbox
- **Breakdown per project** — mana yang paling banyak blocked, task yang perlu perhatian
- **Buat catatan review** — generate catatan markdown berisi ringkasan minggu ini, langsung terbuka di editor

### People / Tim

- **Direktori anggota** — simpan nama, role/jabatan, nomor telepon, email, emoji avatar, dan catatan
- **Avatar otomatis** — inisial nama dengan warna deterministik jika tidak ada emoji
- **Task count per orang** — lihat berapa task yang sedang diassign ke setiap anggota
- **Edit inline** — ubah data anggota langsung dari kartu tanpa modal terpisah

### Areas & Resources

- **Tab Areas** — browse dan navigasi folder `02 Areas` (tanggung jawab & peran)
- **Tab Resources** — browse dan navigasi folder `03 Resources` (referensi & materi)
- **FolderView** — tampilan tree folder dengan child count dan tanggal modifikasi

### MOM (Minutes of Meeting)

- **Template otomatis** — setiap file baru di folder `MOM/` langsung diisi template MOM standar (Tanggal, Peserta, Agenda, Pembahasan, Keputusan, Action Items)
- **MOM Form modal** — isi MOM terstruktur via form, output ke markdown
- **Rapikan MOM dengan AI** — command palette `Rapikan MOM dengan AI` untuk format ulang MOM aktif menggunakan AI

### AI Integration

- **Multi-provider** — dukung Anthropic, OpenAI, Ollama, dan Claude Code sebagai AI provider
- **Konfigurasi via Settings** — atur API key, model, dan base URL per provider
- **Rapikan MOM** — AI merapikan dan menyusun ulang konten MOM yang berantakan menjadi format standar

### MCP Server

- **Local HTTP server** — PARA Hub bisa expose data vault sebagai MCP (Model Context Protocol) server
- **SSE-based** — Claude Desktop atau AI client lain bisa subscribe ke vault events via SSE di `localhost:<port>/sse`
- **Konfigurasi port** — default port `27123`, bisa diubah via Settings
- **Toggle on/off** — aktifkan/nonaktifkan MCP server tanpa restart Obsidian

### Konfigurasi

- **Folder PARA** — sesuaikan nama semua folder (Projects, Areas, Resources, Archive, Inbox) via Settings
- **Manajemen status** — tambah, hapus, dan atur urutan status task kustom
- **Build siap pakai** — output ke folder `dist/` berisi `main.js`, `manifest.json`, dan `styles.css`

---

## Roadmap (Belum Diimplementasi)

| Fitur | Prioritas | Catatan |
|---|---|---|
| Triage otomatis dengan AI | Sedang | Saran folder tujuan saat triage inbox |
| Archive project | Sedang | Pindah folder ke `04 Archive` dari dashboard |
| Project template | Sedang | Pilih template struktur folder saat buat project baru |
| Export summary | Rendah | Export weekly review ke PDF/email |
| Time tracking | Sedang | Catat waktu per task untuk burndown chart |

---

## Struktur Folder yang Dibuat

Saat membuat project baru, plugin otomatis membuat:

```
01 Projects/
└── Nama Project/
    ├── _index.md           ← overview & tujuan project
    ├── Tasks/
    │   └── tasks.md        ← task list (markdown checkboxes)
    ├── Notes/
    ├── MOM/                ← Minutes of Meeting
    ├── Ideas/
    ├── Research/
    └── Resources/
```

---

## Instalasi

### Manual

1. Download `main.js`, `manifest.json`, dan `styles.css` dari [Releases](../../releases/latest)
2. Buat folder `.obsidian/plugins/obsidian-para-hub/` di vault
3. Copy ketiga file ke folder tersebut
4. Aktifkan plugin di `Settings → Community Plugins`

### Development

```bash
git clone https://github.com/mahbubzulkarnain/obsidian-para-hub
cd obsidian-para-hub
npm install
npm run dev
```

Output build ada di folder `dist/`. Copy isinya ke `.obsidian/plugins/obsidian-para-hub/` di vault kamu.

---

## Penggunaan

1. Klik ikon **layout-dashboard** di ribbon kiri Obsidian
2. Atau tekan `Ctrl+P` → "Open PARA Hub"
3. Klik **+ New Project** → masukkan nama project → folder structure dibuat otomatis
4. Gunakan tab **People** untuk menambah anggota tim sebelum assign task
5. Gunakan `Ctrl+P` → **Quick Capture** untuk catat ide ke Inbox dari mana saja

---

## Konfigurasi

`Settings → PARA Hub`:

| Setting | Default | Keterangan |
|---|---|---|
| Projects Folder | `01 Projects` | Folder root semua project |
| Areas Folder | `02 Areas` | Folder tanggung jawab & peran |
| Resources Folder | `03 Resources` | Folder referensi & materi |
| Archive Folder | `04 Archive` | Folder project yang sudah selesai |
| Inbox Folder | `00 Inbox` | Folder quick capture |
| AI Provider | `anthropic` | Provider AI untuk fitur Rapikan MOM |
| MCP Enabled | `false` | Aktifkan MCP server lokal |
| MCP Port | `27123` | Port untuk MCP SSE server |

---

## Tech Stack

| Teknologi | Kegunaan |
|---|---|
| TypeScript | Bahasa utama |
| React 18 | UI komponen dashboard |
| @dnd-kit/core | Drag & drop Kanban board |
| esbuild | Bundler |
| Node.js `http` | MCP SSE server |

---

## Lisensi

MIT
