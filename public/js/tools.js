import {
    formatFileSize,
    getFileTypeLabel,
    escapeHtml,
    showMessage,
    hideMessage,
    showResultCard,
    hideResultCard,
    startDeleteTimer,
    stopDeleteTimer
} from './ui.js';
import { saveHistory } from './history.js';

let pdfjsLib = null;
let JSZipLib = null;

async function ensurePdfAndZip() {
    if (!pdfjsLib) {
        pdfjsLib = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs');
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';
    }
    if (!JSZipLib) {
        const mod = await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');
        JSZipLib = mod.default || mod;
    }
}

function bindDropzone(labelEl, inputEl, onFilesDropped) {
    ['dragenter', 'dragover'].forEach(evt => {
        labelEl.addEventListener(evt, () => labelEl.classList.add('drag-over'), false);
    });
    ['dragleave', 'drop'].forEach(evt => {
        labelEl.addEventListener(evt, () => labelEl.classList.remove('drag-over'), false);
    });
    labelEl.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            onFilesDropped(files);
        }
    });
}

export function sendXhrForm({ url, formData, onProgress, onSuccess, onError }) {
    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && onProgress) {
            onProgress(Math.round((e.loaded / e.total) * 100), 'Mengunggah...');
        }
    });

    xhr.onload = async () => {
        if (xhr.status === 200) {
            if (onProgress) onProgress(100, 'Selesai!');
            const disp = xhr.getResponseHeader('Content-Disposition');
            let filename = 'hasil.pdf';
            if (disp) {
                const match = disp.match(/filename="?([^"]+)"?/);
                if (match && match[1]) filename = match[1];
            }
            const blob = new Blob([xhr.response], { type: 'application/pdf' });
            onSuccess(blob, filename);
        } else {
            let errMsg = `Terjadi kesalahan server (${xhr.status})`;
            try {
                const text = await xhr.response.text();
                const parsed = JSON.parse(text);
                if (parsed.error) errMsg = parsed.error;
            } catch (_) {}
            onError(errMsg);
        }
    };

    xhr.onerror = () => onError('Koneksi jaringan terputus. Periksa internet Anda.');
    xhr.timeout = 300000;
    xhr.ontimeout = () => onError('Waktu proses habis (timeout). Coba file yang lebih kecil.');

    xhr.open('POST', url, true);
    xhr.responseType = 'blob';
    xhr.send(formData);
}

export function initConvertTool() {
    // Sub-mode Switcher (To PDF vs PDF to Images)
    const subPills = document.querySelectorAll('.convert-sub-pill');
    const uploadForm = document.getElementById('uploadForm');
    const pdfToOfficePanel = document.getElementById('pdfToOfficePanel');
    const pdfToImgPanel = document.getElementById('pdfToImgPanel');

    subPills.forEach(pill => {
        pill.addEventListener('click', () => {
            subPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            const mode = pill.getAttribute('data-conv-mode');
            uploadForm.style.display = mode === 'to-pdf' ? 'block' : 'none';
            pdfToOfficePanel.style.display = mode === 'pdf-to-office' ? 'block' : 'none';
            pdfToImgPanel.style.display = mode === 'pdf-to-img' ? 'block' : 'none';
            hideMessage();
            hideResultCard();
        });
    });

    // === SUB-PANEL C: PDF -> WORD (.DOCX) / EXCEL (.XLSX) ===
    const officeInput = document.getElementById('pdfOfficeFileInput');
    const officeLabel = document.getElementById('pdfOfficeFileLabel');
    const officeText = document.getElementById('pdfOfficeFileText');
    const officePreview = document.getElementById('pdfOfficePreview');
    const officeBtn = document.getElementById('pdfOfficeConvertBtn');
    const officeBtnText = document.getElementById('pdfOfficeBtnText');
    const officeSpinner = document.getElementById('pdfOfficeSpinner');
    const officeProgBox = document.getElementById('pdfOfficeProgressBox');
    const officeProgFill = document.getElementById('pdfOfficeProgressFill');
    const officeProgPct = document.getElementById('pdfOfficeProgressPct');
    const officeProgStat = document.getElementById('pdfOfficeProgressStatus');
    const officeFmtPills = document.querySelectorAll('.office-fmt-pill');
    const officeDesc = document.getElementById('pdfOfficeDesc');

    let selectedOfficeFmt = 'docx';
    let selectedPdfForOffice = null;

    const updateOfficeLabels = () => {
        officeBtnText.textContent = selectedOfficeFmt === 'docx'
            ? 'Convert PDF ke Word (.docx)'
            : 'Convert PDF ke Excel (.xlsx)';
        officeDesc.textContent = selectedOfficeFmt === 'docx'
            ? 'Mempertahankan paragraf, font, dan tabel asli ke dokumen Microsoft Word (.docx).'
            : 'Mengekstrak tabel & angka dari setiap halaman PDF menjadi sheet terpisah di Excel (.xlsx).';
    };

    officeFmtPills.forEach(pill => {
        pill.addEventListener('click', () => {
            officeFmtPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            selectedOfficeFmt = pill.getAttribute('data-office-fmt');
            updateOfficeLabels();
            hideMessage();
            hideResultCard();
        });
    });

    const resetOffice = () => {
        selectedPdfForOffice = null;
        officeInput.value = '';
        officeText.textContent = 'Pilih file PDF untuk diubah ke Word / Excel';
        officeBtn.disabled = true;
        officePreview.classList.remove('visible');
    };

    const handleOfficeFile = (file) => {
        if (!file) return resetOffice();
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return showMessage('Silakan pilih file berformat PDF.', 'error');
        }
        selectedPdfForOffice = file;
        officeText.textContent = file.name;
        officeBtn.disabled = false;
        hideMessage();
        hideResultCard();

        document.getElementById('pdfOfficePreviewName').textContent = file.name;
        document.getElementById('pdfOfficePreviewSize').textContent = formatFileSize(file.size);
        officePreview.classList.add('visible');
    };

    officeInput.addEventListener('change', (e) => handleOfficeFile(e.target.files[0]));
    bindDropzone(officeLabel, officeInput, (files) => handleOfficeFile(files[0]));
    document.getElementById('pdfOfficeRemoveBtn').addEventListener('click', () => {
        resetOffice();
        hideMessage();
        hideResultCard();
    });

    officeBtn.addEventListener('click', () => {
        if (!selectedPdfForOffice) return;

        officeBtn.disabled = true;
        officeBtnText.textContent = 'Mengonversi PDF...';
        officeSpinner.style.display = 'inline-block';
        officeProgBox.classList.add('visible');
        hideMessage();
        hideResultCard();

        const formData = new FormData();
        formData.append('file', selectedPdfForOffice);
        formData.append('format', selectedOfficeFmt);

        sendXhrForm({
            url: '/api/pdf-to-office',
            formData,
            onProgress: (pct, label) => {
                officeProgFill.style.width = `${pct}%`;
                officeProgPct.textContent = `${pct}%`;
                officeProgStat.textContent = pct === 100
                    ? (selectedOfficeFmt === 'docx' ? 'Menyusun dokumen Word...' : 'Mengekstrak tabel ke Excel...')
                    : label;
            },
            onSuccess: (blob, filename) => {
                const defaultExt = selectedOfficeFmt;
                const finalName = filename === 'hasil.pdf'
                    ? selectedPdfForOffice.name.replace(/\.pdf$/i, `.${defaultExt}`)
                    : filename;

                document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
                showResultCard({
                    title: selectedOfficeFmt === 'docx' ? 'Konversi ke Word Berhasil' : 'Konversi ke Excel Berhasil',
                    meta: `${finalName} • Ukuran: ${formatFileSize(blob.size)}`,
                    blob,
                    filename: finalName
                });
                saveHistory(`PDF→${defaultExt.toUpperCase()}: ${selectedPdfForOffice.name}`, finalName, blob.size);
                resetOffice();
                setTimeout(() => officeProgBox.classList.remove('visible'), 800);
                updateOfficeLabels();
                officeSpinner.style.display = 'none';
            },
            onError: (msg) => {
                showMessage(msg, 'error');
                officeProgBox.classList.remove('visible');
                officeBtn.disabled = false;
                updateOfficeLabels();
                officeSpinner.style.display = 'none';
            }
        });
    });

    // === SUB-PANEL A: OFFICE / IMAGE -> PDF ===
    const fileInput = document.getElementById('fileInput');
    const fileLabel = document.getElementById('fileLabel');
    const fileText = document.getElementById('fileText');
    const submitBtn = document.getElementById('submitBtn');
    const btnText = document.getElementById('btnText');
    const spinner = document.getElementById('loadingSpinner');
    const previewBox = document.getElementById('filePreview');
    const previewImg = document.getElementById('previewImage');
    const progressBox = document.getElementById('progressContainer');
    const progressFill = document.getElementById('progressBarFill');
    const progressPct = document.getElementById('progressPercentage');
    const progressStat = document.getElementById('progressStatus');

    const resetSelection = () => {
        fileInput.value = '';
        fileText.textContent = 'Pilih atau jatuhkan file di sini';
        submitBtn.disabled = true;
        previewBox.classList.remove('visible');
        previewImg.style.display = 'none';
        previewImg.src = '';
    };

    const handleFileSelected = (file) => {
        if (!file) return resetSelection();
        fileText.textContent = file.name;
        submitBtn.disabled = false;
        hideMessage();
        hideResultCard();
        stopDeleteTimer();

        document.getElementById('previewName').textContent = file.name;
        document.getElementById('previewType').textContent = getFileTypeLabel(file.type);
        document.getElementById('previewSize').textContent = formatFileSize(file.size);

        if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (ev) => {
                previewImg.src = ev.target.result;
                previewImg.style.display = 'block';
            };
            reader.readAsDataURL(file);
        } else {
            previewImg.style.display = 'none';
        }
        previewBox.classList.add('visible');
    };

    fileInput.addEventListener('change', (e) => handleFileSelected(e.target.files[0]));
    bindDropzone(fileLabel, fileInput, (files) => {
        fileInput.files = files;
        handleFileSelected(files[0]);
    });

    document.getElementById('removeFileBtn').addEventListener('click', () => {
        resetSelection();
        hideMessage();
        hideResultCard();
    });

    uploadForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const file = fileInput.files[0];
        if (!file) return;

        if (file.size > 40 * 1024 * 1024) {
            return showMessage('Ukuran file melebihi batas maksimal 40MB.', 'error');
        }

        submitBtn.disabled = true;
        btnText.textContent = 'Memproses...';
        spinner.style.display = 'inline-block';
        progressBox.classList.add('visible');
        hideMessage();
        hideResultCard();

        const formData = new FormData();
        formData.append('file', file);

        sendXhrForm({
            url: '/api/convert',
            formData,
            onProgress: (pct, label) => {
                progressFill.style.width = `${pct}%`;
                progressPct.textContent = `${pct}%`;
                progressStat.textContent = pct === 100 ? 'Mengonversi di LibreOffice...' : label;
            },
            onSuccess: (blob, filename) => {
                document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
                showResultCard({
                    title: 'Konversi Berhasil',
                    meta: `${filename} • Ukuran PDF: ${formatFileSize(blob.size)}`,
                    blob,
                    filename
                });
                saveHistory(file.name, filename, blob.size);
                startDeleteTimer();
                resetSelection();
                setTimeout(() => progressBox.classList.remove('visible'), 800);
                btnText.textContent = 'Convert ke PDF';
                spinner.style.display = 'none';
            },
            onError: (msg) => {
                showMessage(msg, 'error');
                progressBox.classList.remove('visible');
                submitBtn.disabled = false;
                btnText.textContent = 'Convert ke PDF';
                spinner.style.display = 'none';
            }
        });
    });

    // === SUB-PANEL B: PDF -> GAMBAR (PNG/JPG + ZIP CLIENT-SIDE) ===
    const pdfImgInput = document.getElementById('pdfImgFileInput');
    const pdfImgLabel = document.getElementById('pdfImgFileLabel');
    const pdfImgText = document.getElementById('pdfImgFileText');
    const pdfImgPreview = document.getElementById('pdfImgPreview');
    const pdfImgBtn = document.getElementById('pdfImgConvertBtn');
    const pdfImgBtnText = document.getElementById('pdfImgBtnText');
    const pdfImgSpinner = document.getElementById('pdfImgSpinner');

    let selectedPdfForImg = null;

    const resetPdfImg = () => {
        selectedPdfForImg = null;
        pdfImgInput.value = '';
        pdfImgText.textContent = 'Pilih file PDF untuk diekspor ke Gambar';
        pdfImgBtn.disabled = true;
        pdfImgPreview.classList.remove('visible');
    };

    const handlePdfImgFile = (file) => {
        if (!file) return resetPdfImg();
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return showMessage('Silakan pilih file berformat PDF.', 'error');
        }
        selectedPdfForImg = file;
        pdfImgText.textContent = file.name;
        pdfImgBtn.disabled = false;
        hideMessage();
        hideResultCard();

        document.getElementById('pdfImgPreviewName').textContent = file.name;
        document.getElementById('pdfImgPreviewSize').textContent = formatFileSize(file.size);
        pdfImgPreview.classList.add('visible');
    };

    pdfImgInput.addEventListener('change', (e) => handlePdfImgFile(e.target.files[0]));
    bindDropzone(pdfImgLabel, pdfImgInput, (files) => handlePdfImgFile(files[0]));
    document.getElementById('pdfImgRemoveBtn').addEventListener('click', () => {
        resetPdfImg();
        hideMessage();
        hideResultCard();
    });

    pdfImgBtn.addEventListener('click', async () => {
        if (!selectedPdfForImg) return;

        const format = document.getElementById('pdfImgFormat').value; // 'png' atau 'jpeg'
        const scale = parseFloat(document.getElementById('pdfImgScale').value) || 2.0;
        const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        const ext = format === 'jpeg' ? 'jpg' : 'png';

        pdfImgBtn.disabled = true;
        pdfImgSpinner.style.display = 'inline-block';
        hideMessage();

        try {
            await ensurePdfAndZip();
            const buffer = await selectedPdfForImg.arrayBuffer();
            const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
            const totalPages = pdfDoc.numPages;
            const baseName = selectedPdfForImg.name.replace(/\.pdf$/i, '');

            if (totalPages === 1) {
                pdfImgBtnText.textContent = 'Merender halaman 1/1...';
                const page = await pdfDoc.getPage(1);
                const viewport = page.getViewport({ scale });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

                const blob = await new Promise(res => canvas.toBlob(res, mimeType, 0.92));
                const outFilename = `${baseName}-page-1.${ext}`;

                document.getElementById('resultBadge').textContent = 'Diproses 100% di browser';
                showResultCard({
                    title: 'Ekspor Gambar Selesai',
                    meta: `1 halaman (${ext.toUpperCase()}) • Ukuran: ${formatFileSize(blob.size)}`,
                    blob,
                    filename: outFilename
                });
                saveHistory(`PDF→${ext.toUpperCase()}: ${selectedPdfForImg.name}`, outFilename, blob.size);
            } else {
                const zip = new JSZipLib();
                for (let i = 1; i <= totalPages; i++) {
                    pdfImgBtnText.textContent = `Merender halaman ${i}/${totalPages}...`;
                    const page = await pdfDoc.getPage(i);
                    const viewport = page.getViewport({ scale });
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

                    const imgBlob = await new Promise(res => canvas.toBlob(res, mimeType, 0.92));
                    const paddedNum = String(i).padStart(String(totalPages).length, '0');
                    zip.file(`${baseName}-page-${paddedNum}.${ext}`, imgBlob);
                }

                pdfImgBtnText.textContent = 'Mengemas arsip ZIP...';
                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const outFilename = `${baseName}-images.zip`;

                document.getElementById('resultBadge').textContent = 'Diproses 100% di browser';
                showResultCard({
                    title: 'Ekspor Gambar ZIP Selesai',
                    meta: `${totalPages} gambar (${ext.toUpperCase()}) • Ukuran ZIP: ${formatFileSize(zipBlob.size)}`,
                    blob: zipBlob,
                    filename: outFilename
                });
                saveHistory(`PDF→ZIP (${totalPages} hal): ${selectedPdfForImg.name}`, outFilename, zipBlob.size);
            }
        } catch (err) {
            console.error('[PDF to Image Error]:', err);
            showMessage('Gagal mengekspor PDF ke gambar. Pastikan file tidak terproteksi password.', 'error');
        } finally {
            pdfImgBtn.disabled = false;
            pdfImgBtnText.textContent = 'Ekspor Halaman ke ZIP';
            pdfImgSpinner.style.display = 'none';
        }
    });
}

export function initMergeTool() {
    const fileInput = document.getElementById('mergeFileInput');
    const fileLabel = document.getElementById('mergeFileLabel');
    const fileText = document.getElementById('mergeFileText');
    const submitBtn = document.getElementById('mergeSubmitBtn');
    const btnText = document.getElementById('mergeBtnText');
    const spinner = document.getElementById('mergeLoadingSpinner');
    const fileListEl = document.getElementById('mergeFileList');
    const reorderHint = document.getElementById('mergeReorderHint');
    const progressBox = document.getElementById('mergeProgressContainer');
    const progressFill = document.getElementById('mergeProgressBarFill');
    const progressPct = document.getElementById('mergeProgressPercentage');
    const progressStat = document.getElementById('mergeProgressStatus');

    let selectedFiles = [];
    let draggedMergeIndex = null;

    const renderList = () => {
        if (selectedFiles.length > 0) {
            fileText.textContent = `${selectedFiles.length} file PDF siap digabung`;
            submitBtn.disabled = selectedFiles.length < 2;
            reorderHint.style.display = selectedFiles.length >= 2 ? 'block' : 'none';
        } else {
            fileText.textContent = 'Pilih beberapa file PDF';
            submitBtn.disabled = true;
            reorderHint.style.display = 'none';
        }

        fileListEl.innerHTML = '';
        selectedFiles.forEach((file, idx) => {
            const item = document.createElement('div');
            item.className = 'merge-file-item';
            item.draggable = true;

            item.addEventListener('dragstart', (e) => {
                draggedMergeIndex = idx;
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });
            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                draggedMergeIndex = null;
            });
            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
            });
            item.addEventListener('drop', (e) => {
                e.preventDefault();
                if (draggedMergeIndex === null || draggedMergeIndex === idx) return;
                const moved = selectedFiles.splice(draggedMergeIndex, 1)[0];
                selectedFiles.splice(idx, 0, moved);
                renderList();
            });

            item.innerHTML = `
                <span class="drag-handle" title="Geser urutan">⋮⋮</span>
                <span class="merge-file-name">${idx + 1}. ${escapeHtml(file.name)}</span>
                <span class="merge-file-size">${formatFileSize(file.size)}</span>
                <div class="merge-order-btns">
                    <button type="button" class="order-btn up" ${idx === 0 ? 'disabled' : ''} title="Naikkan">▲</button>
                    <button type="button" class="order-btn down" ${idx === selectedFiles.length - 1 ? 'disabled' : ''} title="Turunkan">▼</button>
                </div>
                <button type="button" class="merge-file-remove" title="Hapus">×</button>
            `;

            item.querySelector('.up').addEventListener('click', () => {
                if (idx === 0) return;
                [selectedFiles[idx - 1], selectedFiles[idx]] = [selectedFiles[idx], selectedFiles[idx - 1]];
                renderList();
            });
            item.querySelector('.down').addEventListener('click', () => {
                if (idx === selectedFiles.length - 1) return;
                [selectedFiles[idx + 1], selectedFiles[idx]] = [selectedFiles[idx], selectedFiles[idx + 1]];
                renderList();
            });
            item.querySelector('.merge-file-remove').addEventListener('click', () => {
                selectedFiles.splice(idx, 1);
                fileInput.value = '';
                renderList();
            });

            fileListEl.appendChild(item);
        });
    };

    const addFiles = (fileList) => {
        const pdfs = Array.from(fileList).filter(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
        pdfs.forEach(f => {
            if (!selectedFiles.some(existing => existing.name === f.name && existing.size === f.size)) {
                selectedFiles.push(f);
            }
        });
        if (selectedFiles.length > 10) {
            showMessage('Maksimal 10 file PDF untuk digabungkan.', 'error');
            selectedFiles = selectedFiles.slice(0, 10);
        }
        hideMessage();
        hideResultCard();
        renderList();
    };

    fileInput.addEventListener('change', (e) => addFiles(e.target.files));
    bindDropzone(fileLabel, fileInput, (files) => addFiles(files));

    document.getElementById('mergeForm').addEventListener('submit', (e) => {
        e.preventDefault();
        if (selectedFiles.length < 2) return;

        submitBtn.disabled = true;
        btnText.textContent = 'Menggabungkan...';
        spinner.style.display = 'inline-block';
        progressBox.classList.add('visible');
        hideMessage();
        hideResultCard();

        const formData = new FormData();
        selectedFiles.forEach(f => formData.append('files', f));

        sendXhrForm({
            url: '/api/merge',
            formData,
            onProgress: (pct, label) => {
                progressFill.style.width = `${pct}%`;
                progressPct.textContent = `${pct}%`;
                progressStat.textContent = pct === 100 ? 'Menyusun halaman PDF...' : label;
            },
            onSuccess: (blob, filename) => {
                document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
                showResultCard({
                    title: 'Penggabungan PDF Berhasil',
                    meta: `${selectedFiles.length} dokumen digabung • Ukuran akhir: ${formatFileSize(blob.size)}`,
                    blob,
                    filename
                });
                saveHistory(`Merge (${selectedFiles.length} file)`, filename, blob.size);
                selectedFiles = [];
                fileInput.value = '';
                renderList();
                setTimeout(() => progressBox.classList.remove('visible'), 800);
                btnText.textContent = 'Gabungkan PDF';
                spinner.style.display = 'none';
            },
            onError: (msg) => {
                showMessage(msg, 'error');
                progressBox.classList.remove('visible');
                submitBtn.disabled = false;
                btnText.textContent = 'Gabungkan PDF';
                spinner.style.display = 'none';
            }
        });
    });
}

export function initCompressTool() {
    const fileInput = document.getElementById('compressFileInput');
    const fileLabel = document.getElementById('compressFileLabel');
    const fileText = document.getElementById('compressFileText');
    const submitBtn = document.getElementById('compressSubmitBtn');
    const btnText = document.getElementById('compressBtnText');
    const spinner = document.getElementById('compressLoadingSpinner');
    const previewBox = document.getElementById('compressFilePreview');
    const progressBox = document.getElementById('compressProgressContainer');
    const progressFill = document.getElementById('compressProgressBarFill');
    const progressPct = document.getElementById('compressProgressPercentage');
    const progressStat = document.getElementById('compressProgressStatus');
    const levelPills = document.querySelectorAll('.comp-level-pill');
    const levelDesc = document.getElementById('compressLevelDesc');

    let selectedLevel = 'ebook';
    const descMap = {
        screen: 'Kompresi maksimal (72 DPI) — Ukuran paling kecil, cocok untuk lampiran email/WhatsApp.',
        ebook: 'Seimbang antara kejernihan teks/gambar dan penghematan ukuran file (Direkomendasikan).',
        printer: 'Kualitas tinggi (300 DPI) — Mempertahankan ketajaman gambar untuk dicetak.'
    };

    levelPills.forEach(pill => {
        pill.addEventListener('click', () => {
            levelPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            selectedLevel = pill.getAttribute('data-comp-level');
            levelDesc.textContent = descMap[selectedLevel] || descMap.ebook;
        });
    });

    const resetSelection = () => {
        fileInput.value = '';
        fileText.textContent = 'Pilih file PDF untuk dikompres';
        submitBtn.disabled = true;
        previewBox.classList.remove('visible');
    };

    const handleFileSelected = (file) => {
        if (!file) return resetSelection();
        fileText.textContent = file.name;
        submitBtn.disabled = false;
        hideMessage();
        hideResultCard();

        document.getElementById('compressPreviewName').textContent = file.name;
        document.getElementById('compressPreviewType').textContent = 'PDF Document';
        document.getElementById('compressPreviewSize').textContent = formatFileSize(file.size);
        previewBox.classList.add('visible');
    };

    fileInput.addEventListener('change', (e) => handleFileSelected(e.target.files[0]));
    bindDropzone(fileLabel, fileInput, (files) => {
        fileInput.files = files;
        handleFileSelected(files[0]);
    });

    document.getElementById('compressRemoveFileBtn').addEventListener('click', () => {
        resetSelection();
        hideMessage();
        hideResultCard();
    });

    document.getElementById('compressForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const file = fileInput.files[0];
        if (!file) return;

        const originalSize = file.size;
        submitBtn.disabled = true;
        btnText.textContent = 'Mengompres...';
        spinner.style.display = 'inline-block';
        progressBox.classList.add('visible');
        hideMessage();
        hideResultCard();

        const formData = new FormData();
        formData.append('file', file);
        formData.append('level', selectedLevel);

        sendXhrForm({
            url: '/api/compress',
            formData,
            onProgress: (pct, label) => {
                progressFill.style.width = `${pct}%`;
                progressPct.textContent = `${pct}%`;
                progressStat.textContent = pct === 100 ? 'Mengoptimasi via Ghostscript...' : label;
            },
            onSuccess: (blob, filename) => {
                const savedBytes = Math.max(0, originalSize - blob.size);
                const savedPct = originalSize > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;
                document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
                showResultCard({
                    title: 'Kompresi PDF Selesai',
                    meta: `${formatFileSize(originalSize)} → ${formatFileSize(blob.size)} (Hemat ${savedPct}%)`,
                    blob,
                    filename
                });
                saveHistory(`Compress (${selectedLevel}): ${file.name}`, filename, blob.size);
                resetSelection();
                setTimeout(() => progressBox.classList.remove('visible'), 800);
                btnText.textContent = 'Kompres PDF';
                spinner.style.display = 'none';
            },
            onError: (msg) => {
                showMessage(msg, 'error');
                progressBox.classList.remove('visible');
                submitBtn.disabled = false;
                btnText.textContent = 'Kompres PDF';
                spinner.style.display = 'none';
            }
        });
    });
}

