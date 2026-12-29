# 📋 Implementation Plan: Convert to PDF Feature Expansion

## ✅ Analisis Fitur (All Free Tools)

Setelah menganalisis ke-9 fitur yang Anda pilih, **SEMUA fitur bisa diimplementasikan dengan tools FREE/open source**. Tidak ada yang membutuhkan alat berbayar.

### Detail Tools yang Akan Digunakan:

| # | Fitur | Tools/Library | Status |
|---|-------|---------------|--------|
| 1 | Merge PDF | `pdf-lib` (npm, MIT License) | ✅ FREE |
| 2 | Compress PDF | Ghostscript (open source, sudah ada di Ubuntu) | ✅ FREE |
| 3 | Drag & Drop + Preview | Native HTML5 Drag & Drop API + FileReader | ✅ FREE |
| 4 | Dark Mode | Pure CSS + Vanilla JS | ✅ FREE |
| 5 | Progress Bar Detail | Native Fetch API + ReadableStream | ✅ FREE |
| 6 | Download History | Browser localStorage | ✅ FREE |
| 7 | Auto Delete Timer | Node.js setTimeout + cron job | ✅ FREE |
| 8 | Offline Mode Indicator | navigator.onLine + event listeners | ✅ FREE |
| 9 | Push Notification | Web Push API + Service Worker (self-hosted) | ✅ FREE |

---

## 🎯 Implementation Roadmap

### **Fase 1: Foundation & Quick Wins** (Low Complexity)
*Fitur yang tidak mengubah arsitektur existing, bisa langsung di-deploy*

#### 1.1 Dark Mode
- **Files to Create/Modify:**
  - `public/style.css` (tambah CSS variables untuk theme)
  - `public/script.js` (toggle logic + localStorage)
  - `public/index.html` (tambah toggle button)
- **Complexity:** Low
- **Dependencies:** None
- **Security Impact:** None (pure frontend)

#### 1.2 Offline Mode Indicator
- **Files to Create/Modify:**
  - `public/script.js` (event listeners untuk online/offline)
  - `public/style.css` (styling untuk indicator)
  - `public/index.html` (tambah indicator element)
- **Complexity:** Low
- **Dependencies:** None
- **Security Impact:** None (pure frontend)

#### 1.3 Download History
- **Files to Create/Modify:**
  - `public/script.js` (localStorage logic untuk save/retrieve history)
  - `public/style.css` (styling untuk history list)
  - `public/index.html` (tambah history section)
- **Complexity:** Low
- **Dependencies:** None
- **Security Impact:** Low (hanya client-side, tidak ada data sensitif di localStorage)

---

### **Fase 2: UX Enhancement** (Medium Complexity)
*Fitur yang meningkatkan user experience tapi masih frontend-focused*

#### 2.1 Drag & Drop dengan Preview
- **Files to Create/Modify:**
  - `public/script.js` (drag & drop handlers + FileReader untuk preview)
  - `public/style.css` (styling untuk drop zone + preview)
  - `public/index.html` (update upload section)
- **Complexity:** Medium
- **Dependencies:** None
- **Security Impact:** Low (preview di client-side, tidak upload sebelum user confirm)

#### 2.2 Progress Bar Detail
- **Files to Create/Modify:**
  - `public/script.js` (ganti fetch dengan XMLHttpRequest atau fetch + ReadableStream untuk track progress)
  - `public/style.css` (progress bar styling)
  - `public/index.html` (update progress section)
- **Complexity:** Medium
- **Dependencies:** None
- **Security Impact:** None (pure frontend)

---

### **Fase 3: Backend Features** (Medium-High Complexity)
*Fitur yang membutuhkan perubahan backend*

#### 3.1 Auto Delete Timer
- **Files to Create/Modify:**
  - `src/routes/convert.js` (tambah parameter `deleteAfter` di response)
  - `src/services/converter.js` (optional: schedule deletion)
  - `src/config.js` (tambah default timer options)
  - `.env` (tambah `DEFAULT_DELETE_TIMER=3600`)
  - `public/script.js` (tampilkan countdown timer di UI)
  - Cron job existing sudah handle cleanup, jadi ini hanya UI enhancement
- **Complexity:** Medium
- **Dependencies:** None
- **Security Impact:** Low (timer hanya informational, actual deletion sudah ada di cron)

#### 3.2 Merge PDF
- **Files to Create/Modify:**
  - `src/routes/merge.js` (new file - endpoint POST /api/merge)
  - `src/services/merger.js` (new file - wrapper untuk pdf-lib)
  - `src/middleware/fileValidation.js` (update untuk accept multiple files)
  - `src/server.js` (register new route)
  - `public/index.html` (tambah tab/section untuk merge)
  - `public/script.js` (handle multiple file upload untuk merge)
  - `public/style.css` (styling untuk merge UI)
  - `package.json` (add `pdf-lib` dependency)
- **Complexity:** Medium-High
- **Dependencies:** `pdf-lib` (npm install)
- **Security Impact:** Medium
  - **Pre-deploy:** Validasi magic bytes untuk semua file, limit jumlah file (max 10), limit total size
  - **Post-deploy:** Monitor RAM usage saat merge banyak file, auto-cleanup merged files

#### 3.3 Compress PDF
- **Files to Create/Modify:**
  - `src/routes/compress.js` (new file - endpoint POST /api/compress)
  - `src/services/compressor.js` (new file - wrapper untuk Ghostscript)
  - `src/middleware/fileValidation.js` (update untuk accept PDF input)
  - `src/server.js` (register new route)
  - `public/index.html` (tambah tab/section untuk compress)
  - `public/script.js` (handle compress flow)
  - `public/style.css` (styling untuk compress UI)
  - `package.json` (optional: add `child_process` wrapper jika perlu)
- **Complexity:** Medium-High
- **Dependencies:** Ghostscript (harus install di VPS: `sudo apt install ghostscript`)
- **Security Impact:** Medium-High
  - **Pre-deploy:** 
    - Validasi PDF input (magic bytes + extension)
    - Limit file size untuk compress (max 50MB)
    - Timeout ketat (Ghostscript bisa lama untuk file besar)
    - Sanitize filename untuk prevent command injection
  - **Post-deploy:** 
    - Monitor CPU usage saat compress
    - Test dengan malicious PDF (fuzzing)
    - Rate limiting untuk prevent abuse

---

### **Fase 4: Advanced Features** (High Complexity)
*Fitur yang membutuhkan arsitektur kompleks atau third-party integration*

#### 4.1 Push Notification
- **Files to Create/Modify:**
  - `src/services/push.js` (new file - VAPID keys generation + push logic)
  - `src/routes/subscribe.js` (new file - endpoint POST /api/subscribe untuk save subscription)
  - `src/server.js` (register new route)
  - `public/script.js` (request permission + subscribe logic)
  - `public/sw.js` (update untuk handle push events)
  - `.env` (tambah VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  - `package.json` (add `web-push` dependency)
- **Complexity:** High
- **Dependencies:** `web-push` (npm install), VAPID keys (generate sekali)
- **Security Impact:** High
  - **Pre-deploy:**
    - Generate VAPID keys dengan `web-push generate-vapid-keys`
    - Store private key di `.env` (jangan commit ke git)
    - Validate subscription object di backend
    - Rate limiting untuk subscribe endpoint
  - **Post-deploy:**
    - Test push notification di multiple browsers
    - Monitor push delivery rate
    - Handle expired subscriptions
    - Ensure VAPID keys tidak leak di logs

---

## 📊 Summary Table

| Fase | Fitur | Complexity | Dependencies | Security Impact |
|------|-------|------------|--------------|-----------------|
| 1.1 | Dark Mode | Low | None | None |
| 1.2 | Offline Mode Indicator | Low | None | None |
| 1.3 | Download History | Low | None | Low |
| 2.1 | Drag & Drop + Preview | Medium | None | Low |
| 2.2 | Progress Bar Detail | Medium | None | None |
| 3.1 | Auto Delete Timer | Medium | None | Low |
| 3.2 | Merge PDF | Medium-High | `pdf-lib` | Medium |
| 3.3 | Compress PDF | Medium-High | Ghostscript | Medium-High |
| 4.1 | Push Notification | High | `web-push`, VAPID keys | High |

---

## 🔒 Security Checklist (Global)

### Pre-Deployment:
- [ ] Validasi magic bytes untuk semua file input
- [ ] Whitelist extension yang diizinkan
- [ ] Limit file size per fitur
- [ ] Rate limiting per IP
- [ ] Timeout ketat untuk semua operasi
- [ ] Sanitize filename untuk prevent path traversal
- [ ] Isolated profile untuk LibreOffice/Ghostscript
- [ ] Auto-cleanup file di `tmp/` setelah download
- [ ] Test dengan malicious files (fuzzing)

### Post-Deployment:
- [ ] Monitor RAM & CPU usage via PM2
- [ ] Check Nginx logs untuk suspicious activity
- [ ] Verify auto-cleanup berjalan (cron job)
- [ ] Test rate limiting dengan multiple requests
- [ ] Verify Basic Auth masih berfungsi
- [ ] Check SSL certificate validity
- [ ] Monitor queue length untuk detect bottleneck

---

## 🚀 Recommended Implementation Order

Berdasarkan **value vs complexity** dan **dependency chain**, urutan implementasi yang saya rekomendasikan:

1. **Dark Mode** (Fase 1.1) - Quick win, modern expectation
2. **Offline Mode Indicator** (Fase 1.2) - Quick win, PWA enhancement
3. **Download History** (Fase 1.3) - Quick win, useful for users
4. **Drag & Drop + Preview** (Fase 2.1) - Great UX improvement
5. **Progress Bar Detail** (Fase 2.2) - Better feedback untuk file besar
6. **Auto Delete Timer** (Fase 3.1) - Privacy enhancement
7. **Merge PDF** (Fase 3.2) - High value feature
8. **Compress PDF** (Fase 3.3) - High value feature, butuh Ghostscript
9. **Push Notification** (Fase 4.1) - Advanced feature, high complexity
