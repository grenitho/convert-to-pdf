# 📄 Context Document: Convert to PDF (Current State)

## 1. Ringkasan Proyek
**Convert to PDF** adalah aplikasi web self-hosted yang berjalan di VPS pribadi. Tujuannya adalah untuk mengonversi file Office (Word, Excel, PowerPoint) dan gambar menjadi PDF secara privat, aman, dan tanpa batasan harian buatan. Aplikasi ini dibagikan hanya kepada orang terdekat (pasangan/teman) menggunakan Basic Authentication.

## 2. Stack Teknologi & Arsitektur
- **OS:** Ubuntu 24.04 LTS (Bare Metal, bukan Docker).
- **Backend:** Node.js v20.20.2 + Express.js.
- **Engine Konversi:** LibreOffice 24.2.7.2 (Headless) + Font Microsoft (`ttf-mscorefonts-installer`).
- **Queue System:** `p-queue` (In-process, concurrency = 1 untuk menghemat RAM).
- **Frontend:** HTML5, CSS3, Vanilla JS (Single Page).
- **Reverse Proxy:** Nginx (Sudah ada di VPS sebelum proyek ini, menumpang virtual host).
- **Process Manager:** PM2 v7.0.4.
- **SSL:** Let's Encrypt (Certbot) via DuckDNS (`allfilestopdf.duckdns.org`).
- **PWA:** Service Worker + Manifest (Network-first strategy, bypass auth untuk aset statis).

## 3. Fitur Utama yang Sudah Terimplementasi
1. **Konversi Universal:** Mendukung `.docx`, `.xlsx`, `.pptx`, `.jpg`, `.png`, dll.
2. **Keamanan Ketat:** 
   - Basic Auth di level Nginx.
   - Validasi Magic Bytes (`file-type`) + Whitelist Ekstensi.
   - Isolated LibreOffice Profile (`/tmp/lo_profile_<random>`) + Flag `--safe-mode`.
   - Rate Limiting & Timeout (180 detik).
3. **Stabilitas & Resource Management:**
   - Limit file 40MB (dengan warning UI untuk file >25MB).
   - Sistem Queue (Concurrency 1) mencegah OOM.
   - Auto-cleanup file di folder `tmp/` setelah download.
   - Preservasi nama file asli saat download (misal: `Laporan.docx` -> `Laporan.pdf`).
4. **Progressive Web App (PWA):**
   - Bisa di-install di Desktop & Mobile (Fullscreen, standalone).
   - Service Worker caching (Network-first, skip API & POST requests).
   - Bypass Basic Auth di Nginx untuk file PWA (`manifest.json`, `sw.js`, icons).
5. **Footer Credit:** Tulisan kecil "made by grenitho — 2026" di pojok kanan bawah (biru tua, italic).

## 4. Konfigurasi VPS & Environment
- **Lokasi Aplikasi:** `/opt/convert-to-pdf-app` (Dimiliki oleh user `ubuntu`).
- **Port:** Backend listen di `localhost:3000`.
- **Domain:** `allfilestopdf.duckdns.org`.
- **Aplikasi Lain di VPS (Konteks Penting):**
  - PocketBase (`alien-db.duckdns.org`) di port 8090.
  - Docker Containers: `waha-todolist` (WAHA/WhatsApp API, memakan ~900MB RAM via Chromium) dan `n8n_honda`.
  - *Catatan:* RAM VPS total 3.6GB. Swap 2GB aktif sebagai jaring pengaman.

### File `.env` (Production)
```env
PORT=3000
NODE_ENV=production
MAX_FILE_SIZE=41943040 # 40MB dalam bytes
UPLOAD_DIR=./tmp/uploads
CONVERTED_DIR=./tmp/converted
CONVERSION_TIMEOUT=180000 # 180 detik