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

    document.getElementById('uploadForm').addEventListener('submit', (e) => {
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
                saveHistory(`Compress: ${file.name}`, filename, blob.size);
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
