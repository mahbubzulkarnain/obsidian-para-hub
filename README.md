# PARA Hub

Plugin Obsidian untuk manajemen proyek berbasis metode **PARA** (Projects, Areas, Resources, Archives) — satu dashboard untuk membuat project, mengelola tasks, catatan, MOM, ide, dan resources, tanpa keluar dari vault.

## Fitur

### Dashboard & Navigation
- **Dashboard full-screen** — tampilan terpusat dengan 5 tab: Projects, Kanban, Inbox, Review, People
- **Buat project otomatis** — satu klik membuat folder structure lengkap
- **Per-project workspace** — setiap project punya folder `Tasks/`, `Notes/`, `MOM/`, `Ideas/`, `Research/`, `Resources/`

### Task Management
- **Task list per project** — tambah, hapus, dan ubah status task langsung dari dashboard
- **Custom task status** — 4 status bawaan (To Do, In Progress, Done, Cancelled) + bisa tambah status sendiri (mis. On Testing, Review, Staging) via Settings
- **Task dependency** — tandai task sebagai "blocked by" task lain; chip blocker otomatis hijau jika task pemblokir selesai
- **Assign ke anggota tim** — pilih assignee dari daftar People; avatar muncul inline di task row

### Kanban Board
- **Visualisasi per project** — kolom otomatis mengikuti status yang dikonfigurasi
- **Drag & drop** — pindahkan kartu antar kolom untuk ubah status
- **Assignee avatar** — avatar anggota tim tampil di setiap kartu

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

### MOM (Minutes of Meeting)
- **Template otomatis** — setiap file baru di folder `MOM/` langsung diisi template MOM standar (Tanggal, Peserta, Agenda, Hasil, Action Items)

### Konfigurasi
- **Folder PARA** — sesuaikan nama semua folder (Projects, Areas, Resources, Archive, Inbox) via Settings
- **Manajemen status** — tambah, hapus, dan atur status task kustom; status bawaan tidak bisa dihapus
- **Build siap pakai** — output ke folder `dist/` berisi `main.js`, `manifest.json`, dan `styles.css`

## Struktur Folder yang Dibuat

Saat membuat project baru, plugin otomatis membuat:

```
01 Projects/
└── Nama Project/
    ├── _index.md       ← overview & tujuan project
    ├── Tasks/
    │   └── tasks.md    ← task list (markdown checkboxes)
    ├── Notes/
    ├── MOM/            ← Minutes of Meeting
    ├── Ideas/
    ├── Research/
    └── Resources/
```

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

## Penggunaan

1. Klik ikon **layout-dashboard** di ribbon kiri Obsidian
2. Atau tekan `Ctrl+P` → "Open PARA Hub"
3. Klik **+ New Project** → masukkan nama project → folder structure dibuat otomatis
4. Gunakan tab **People** untuk menambah anggota tim sebelum assign task

## Konfigurasi

`Settings → PARA Hub` — sesuaikan path folder PARA dan kelola status task:

| Setting | Default |
|---|---|
| Projects Folder | `01 Projects` |
| Areas Folder | `02 Areas` |
| Resources Folder | `03 Resources` |
| Archive Folder | `04 Archive` |
| Inbox Folder | `00 Inbox` |

## Tech Stack

- TypeScript
- React 18
- @dnd-kit/core (drag & drop Kanban)
- esbuild

## Lisensi

MIT
