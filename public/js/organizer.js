import { formatFileSize, showMessage, hideMessage, showResultCard, hideResultCard } from './ui.js';
import { saveHistory } from './history.js';

let pdfjsLib = null;
let PDFLib = null;

async function ensureLibrariesLoaded() {
    if (!pdfjsLib) {
        pdfjsLib = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs');
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs';
    }
    if (!PDFLib) {
        PDFLib = await import('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm');
    }
}

export function initOrganizeTool() {
    const fileInput = document.getElementById('organizeFileInput');
    const fileLabel = document.getElementById('organizeFileLabel');
    const workspace = document.getElementById('organizeWorkspace');
    const docNameEl = document.getElementById('organizeDocName');
    const pageCountEl = document.getElementById('organizePageCount');
    const pagesGrid = document.getElementById('pagesGrid');
    if (pagesGrid) enableTouchPageReorder(pagesGrid, () => pagesState, () => renderPagesGrid());
    const saveBtn = document.getElementById('organizeSaveBtn');
    const btnText = document.getElementById('organizeBtnText');
    const spinner = document.getElementById('organizeLoadingSpinner');
    const rangeInput = document.getElementById('pageRangeInput');

    let currentFile = null;
    let rawPdfBytes = null;
    // State tiap kartu halaman: { id, originalIndex (0-based), rotation (0/90/180/270), included (bool), canvas }
    let pagesState = [];
    let draggedIndex = null;

    const resetWorkspace = () => {
        currentFile = null;
        rawPdfBytes = null;
        pagesState = [];
        fileInput.value = '';
        rangeInput.value = '';
        pagesGrid.innerHTML = '';
        workspace.style.display = 'none';
        fileLabel.style.display = 'flex';
        saveBtn.disabled = true;
    };

    const updateActiveCount = () => {
        const activePages = pagesState.filter(p => p.included);
        pageCountEl.textContent = `${activePages.length} dari ${pagesState.length} Halaman dipilih`;
        saveBtn.disabled = activePages.length === 0;
    };

    const renderPagesGrid = () => {
        pagesGrid.innerHTML = '';
        pagesState.forEach((item, idx) => {
            const card = document.createElement('div');
            card.className = `page-card ${item.included ? '' : 'excluded'}`;
            card.draggable = true;
            card.dataset.index = idx;

            // Drag & Drop Reorder Events
            card.addEventListener('dragstart', (e) => {
                draggedIndex = idx;
                card.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
            });

            card.addEventListener('dragend', () => {
                card.classList.remove('dragging');
                draggedIndex = null;
            });

            card.addEventListener('dragover', (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
            });

            card.addEventListener('drop', (e) => {
                e.preventDefault();
                if (draggedIndex === null || draggedIndex === idx) return;
                const moved = pagesState.splice(draggedIndex, 1)[0];
                pagesState.splice(idx, 0, moved);
                renderPagesGrid();
            });

            const thumbWrap = document.createElement('div');
            thumbWrap.className = 'page-thumb-wrapper';
            item.canvas.style.transform = `rotate(${item.rotation}deg)`;
            thumbWrap.appendChild(item.canvas);

            const footer = document.createElement('div');
            footer.className = 'page-card-footer';
            footer.innerHTML = `
                <span class="page-number-badge">#${idx + 1} (Asli ${item.originalIndex + 1})</span>
                <div class="page-actions">
                    <button type="button" class="page-action-btn rotate" title="Putar 90°">↻</button>
                    <button type="button" class="page-action-btn delete" title="${item.included ? 'Hapus halaman' : 'Pulihkan halaman'}">
                        ${item.included ? '✕' : '+'}
                    </button>
                </div>
            `;

            footer.querySelector('.rotate').addEventListener('click', (e) => {
                e.stopPropagation();
                item.rotation = (item.rotation + 90) % 360;
                item.canvas.style.transform = `rotate(${item.rotation}deg)`;
            });

            footer.querySelector('.delete').addEventListener('click', (e) => {
                e.stopPropagation();
                item.included = !item.included;
                renderPagesGrid();
                updateActiveCount();
            });

            card.appendChild(thumbWrap);
            card.appendChild(footer);
            pagesGrid.appendChild(card);
        });

        updateActiveCount();
    };

    const loadPdfFile = async (file) => {
        if (!file) return;
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return showMessage('Silakan pilih file berformat PDF.', 'error');
        }

        hideMessage();
        hideResultCard();
        currentFile = file;
        docNameEl.textContent = file.name;
        fileLabel.style.display = 'none';
        workspace.style.display = 'block';
        pagesGrid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:24px;font-size:13px;color:var(--subheader-color);">Merender pratinjau halaman...</div>';

        try {
            await ensureLibrariesLoaded();
            const buffer = await file.arrayBuffer();
            rawPdfBytes = buffer.slice(0);

            const loadingTask = pdfjsLib.getDocument({ data: buffer });
            const pdfDoc = await loadingTask.promise;
            const totalPages = pdfDoc.numPages;

            pagesState = [];
            for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
                const page = await pdfDoc.getPage(pageNum);
                const viewport = page.getViewport({ scale: 0.35 });
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = viewport.width;
                canvas.height = viewport.height;

                await page.render({ canvasContext: ctx, viewport }).promise;

                pagesState.push({
                    originalIndex: pageNum - 1,
                    rotation: 0,
                    included: true,
                    canvas
                });
            }

            renderPagesGrid();
        } catch (err) {
            console.error('[Organize Error]:', err);
            showMessage('Gagal membaca struktur PDF. Pastikan file tidak rusak atau terproteksi password.', 'error');
            resetWorkspace();
        }
    };

    fileInput.addEventListener('change', (e) => loadPdfFile(e.target.files[0]));

    ['dragenter', 'dragover'].forEach(evt => {
        fileLabel.addEventListener(evt, () => fileLabel.classList.add('drag-over'), false);
    });
    ['dragleave', 'drop'].forEach(evt => {
        fileLabel.addEventListener(evt, () => fileLabel.classList.remove('drag-over'), false);
    });
    fileLabel.addEventListener('drop', (e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            loadPdfFile(e.dataTransfer.files[0]);
        }
    });

    document.getElementById('organizeResetBtn').addEventListener('click', () => {
        resetWorkspace();
        hideMessage();
        hideResultCard();
    });

    // Split / Filter Halaman berdasarkan input rentang (contoh: "1-3, 5")
    document.getElementById('applyRangeBtn').addEventListener('click', () => {
        const raw = rangeInput.value.trim();
        if (!raw) return;

        const selectedSet = new Set();
        const parts = raw.split(',');
        for (const part of parts) {
            const trimmed = part.trim();
            if (trimmed.includes('-')) {
                const [startStr, endStr] = trimmed.split('-');
                const start = parseInt(startStr, 10);
                const end = parseInt(endStr, 10);
                if (!isNaN(start) && !isNaN(end) && start <= end) {
                    for (let i = start; i <= end; i++) selectedSet.add(i);
                }
            } else {
                const num = parseInt(trimmed, 10);
                if (!isNaN(num)) selectedSet.add(num);
            }
        }

        if (selectedSet.size === 0) {
            return showMessage('Format rentang tidak valid. Gunakan format seperti: 1-3, 5', 'error');
        }

        hideMessage();
        pagesState.forEach((item, idx) => {
            // Cocokkan berdasarkan nomor posisi kartu saat ini (1-based)
            item.included = selectedSet.has(idx + 1);
        });
        renderPagesGrid();
    });

    document.getElementById('selectAllPagesBtn').addEventListener('click', () => {
        rangeInput.value = '';
        pagesState.forEach(item => { item.included = true; });
        renderPagesGrid();
    });

    // Build PDF baru dengan pdf-lib & trigger download
    saveBtn.addEventListener('click', async () => {
        const activePages = pagesState.filter(p => p.included);
        if (!rawPdfBytes || activePages.length === 0) return;

        saveBtn.disabled = true;
        btnText.textContent = 'Menyusun PDF...';
        spinner.style.display = 'inline-block';
        hideMessage();

        try {
            await ensureLibrariesLoaded();
            const { PDFDocument, degrees } = PDFLib;

            const srcDoc = await PDFDocument.load(rawPdfBytes, { ignoreEncryption: true });
            const newDoc = await PDFDocument.create();

            const indicesToCopy = activePages.map(p => p.originalIndex);
            const copiedPages = await newDoc.copyPages(srcDoc, indicesToCopy);

            copiedPages.forEach((page, i) => {
                const addedRot = activePages[i].rotation;
                if (addedRot !== 0) {
                    const currentRot = page.getRotation().angle;
                    page.setRotation(degrees((currentRot + addedRot) % 360));
                }
                newDoc.addPage(page);
            });

            const outBytes = await newDoc.save();
            const blob = new Blob([outBytes], { type: 'application/pdf' });
            const baseName = currentFile.name.replace(/\.pdf$/i, '');
            const outFilename = `${baseName}-organized.pdf`;

            document.getElementById('resultBadge').textContent = 'Diproses 100% di browser';
            showResultCard({
                title: 'PDF Berhasil Diatur',
                meta: `${activePages.length} halaman disimpan • Ukuran: ${formatFileSize(blob.size)}`,
                blob,
                filename: outFilename
            });
            saveHistory(`Organize: ${currentFile.name}`, outFilename, blob.size);
        } catch (err) {
            console.error('[Organize Save Error]:', err);
            showMessage('Gagal menyimpan PDF baru. Silakan coba lagi.', 'error');
        } finally {
            saveBtn.disabled = false;
            btnText.textContent = 'Simpan & Download PDF Baru';
            spinner.style.display = 'none';
        }
    });
}

// Mobile Touch Reorder Helper untuk Kartu Halaman
function enableTouchPageReorder(gridEl, getPagesState, onReordered) {
    let touchDragIdx = null;
    let touchDragCard = null;

    gridEl.addEventListener('touchstart', (e) => {
        if (e.target.closest('button')) return;
        const card = e.target.closest('.page-card');
        if (!card) return;
        touchDragCard = card;
        touchDragIdx = parseInt(card.dataset.index, 10);
        card.classList.add('dragging');
    }, { passive: true });

    gridEl.addEventListener('touchmove', (e) => {
        if (!touchDragCard) return;
        e.preventDefault();
        const touch = e.touches[0];
        const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
        const overCard = targetEl ? targetEl.closest('.page-card') : null;
        if (overCard && overCard !== touchDragCard && gridEl.contains(overCard)) {
            const cards = Array.from(gridEl.children);
            const fromIdx = cards.indexOf(touchDragCard);
            const toIdx = cards.indexOf(overCard);
            if (fromIdx < toIdx) {
                gridEl.insertBefore(touchDragCard, overCard.nextSibling);
            } else {
                gridEl.insertBefore(touchDragCard, overCard);
            }
        }
    }, { passive: false });

    gridEl.addEventListener('touchend', () => {
        if (!touchDragCard) return;
        touchDragCard.classList.remove('dragging');
        const newOrder = Array.from(gridEl.children).map(c => parseInt(c.dataset.index, 10));
        const state = getPagesState();
        const reordered = newOrder.map(i => state[i]).filter(Boolean);
        if (reordered.length === state.length && touchDragIdx !== null) {
            state.splice(0, state.length, ...reordered);
            onReordered();
        }
        touchDragCard = null;
        touchDragIdx = null;
    });
}
