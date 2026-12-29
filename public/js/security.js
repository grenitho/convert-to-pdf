import { formatFileSize, showMessage, hideMessage, showResultCard, hideResultCard } from './ui.js';
import { saveHistory } from './history.js';
import { sendXhrForm } from './tools.js';

let PDFLib = null;

async function ensurePdfLib() {
    if (!PDFLib) {
        PDFLib = await import('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm');
    }
}

export function initSecurityTool() {
    const fileInput = document.getElementById('securityFileInput');
    const fileLabel = document.getElementById('securityFileLabel');
    const fileText = document.getElementById('securityFileText');
    const previewBox = document.getElementById('securityFilePreview');
    const submitBtn = document.getElementById('securitySubmitBtn');
    const btnText = document.getElementById('securityBtnText');
    const spinner = document.getElementById('securityLoadingSpinner');
    const modePills = document.querySelectorAll('.sec-mode-pill');
    const watermarkFields = document.getElementById('watermarkFields');
    const passwordFields = document.getElementById('passwordFields');
    const passwordLabel = document.getElementById('passwordFieldLabel');

    let currentMode = 'watermark';
    let selectedFile = null;

    const updateButtonLabel = () => {
        if (currentMode === 'watermark') btnText.textContent = 'Terapkan Watermark';
        else if (currentMode === 'protect') btnText.textContent = 'Kunci PDF dengan Password';
        else btnText.textContent = 'Hapus Password PDF';
    };

    modePills.forEach(pill => {
        pill.addEventListener('click', () => {
            modePills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            currentMode = pill.getAttribute('data-sec-mode');

            if (currentMode === 'watermark') {
                watermarkFields.style.display = 'block';
                passwordFields.style.display = 'none';
            } else {
                watermarkFields.style.display = 'none';
                passwordFields.style.display = 'block';
                passwordLabel.textContent = currentMode === 'protect'
                    ? 'Buat Password Baru (Enkripsi AES-256)'
                    : 'Masukkan Password PDF Saat Ini untuk Membuka';
            }
            updateButtonLabel();
            hideMessage();
            hideResultCard();
        });
    });

    const resetSelection = () => {
        selectedFile = null;
        fileInput.value = '';
        fileText.textContent = 'Pilih file PDF untuk Watermark atau Password';
        submitBtn.disabled = true;
        previewBox.classList.remove('visible');
    };

    const handleFile = (file) => {
        if (!file) return resetSelection();
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            return showMessage('Silakan pilih file berformat PDF.', 'error');
        }
        selectedFile = file;
        fileText.textContent = file.name;
        submitBtn.disabled = false;
        hideMessage();
        hideResultCard();

        document.getElementById('securityPreviewName').textContent = file.name;
        document.getElementById('securityPreviewSize').textContent = formatFileSize(file.size);
        previewBox.classList.add('visible');
    };

    fileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
    ['dragenter', 'dragover'].forEach(evt => {
        fileLabel.addEventListener(evt, () => fileLabel.classList.add('drag-over'), false);
    });
    ['dragleave', 'drop'].forEach(evt => {
        fileLabel.addEventListener(evt, () => fileLabel.classList.remove('drag-over'), false);
    });
    fileLabel.addEventListener('drop', (e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    document.getElementById('securityRemoveFileBtn').addEventListener('click', () => {
        resetSelection();
        hideMessage();
        hideResultCard();
    });

    submitBtn.addEventListener('click', async () => {
        if (!selectedFile) return;

        // MODE 1: WATERMARK CLIENT-SIDE (100% DI BROWSER)
        if (currentMode === 'watermark') {
            const text = document.getElementById('watermarkText').value.trim();
            if (!text) return showMessage('Teks watermark tidak boleh kosong.', 'error');

            const position = document.getElementById('watermarkPosition').value;
            const colorChoice = document.getElementById('watermarkColor').value;

            submitBtn.disabled = true;
            btnText.textContent = 'Menambahkan Watermark...';
            spinner.style.display = 'inline-block';
            hideMessage();

            try {
                await ensurePdfLib();
                const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

                const bytes = await selectedFile.arrayBuffer();
                const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
                const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
                const pages = pdfDoc.getPages();

                const colorMap = {
                    gray: rgb(0.45, 0.45, 0.45),
                    red: rgb(0.85, 0.15, 0.15),
                    blue: rgb(0.15, 0.35, 0.85)
                };
                const chosenColor = colorMap[colorChoice] || colorMap.gray;

                pages.forEach(page => {
                    const { width, height } = page.getSize();
                    if (position === 'diagonal') {
                        const fontSize = Math.max(24, Math.min(width, height) * 0.08);
                        const textWidth = font.widthOfTextAtSize(text, fontSize);
                        page.drawText(text, {
                            x: (width - textWidth * 0.7) / 2,
                            y: height / 2 - (textWidth * 0.35),
                            size: fontSize,
                            font,
                            color: chosenColor,
                            opacity: 0.25,
                            rotate: degrees(45)
                        });
                    } else {
                        const fontSize = 11;
                        const textWidth = font.widthOfTextAtSize(text, fontSize);
                        page.drawText(text, {
                            x: (width - textWidth) / 2,
                            y: 22,
                            size: fontSize,
                            font,
                            color: chosenColor,
                            opacity: 0.65
                        });
                    }
                });

                const outBytes = await pdfDoc.save();
                const blob = new Blob([outBytes], { type: 'application/pdf' });
                const outFilename = selectedFile.name.replace(/\.pdf$/i, '-watermarked.pdf');

                document.getElementById('resultBadge').textContent = 'Diproses 100% di browser';
                showResultCard({
                    title: 'Watermark Berhasil Ditambahkan',
                    meta: `${pages.length} halaman dicap "${text}" • Ukuran: ${formatFileSize(blob.size)}`,
                    blob,
                    filename: outFilename
                });
                saveHistory(`Watermark: ${selectedFile.name}`, outFilename, blob.size);
            } catch (err) {
                console.error('[Watermark Error]:', err);
                showMessage('Gagal memproses PDF. Pastikan file tidak terenkripsi password.', 'error');
            } finally {
                submitBtn.disabled = false;
                updateButtonLabel();
                spinner.style.display = 'none';
            }
            return;
        }

        // MODE 2 & 3: PROTECT / UNLOCK PASSWORD (SERVER QPDF)
        const password = document.getElementById('pdfPasswordInput').value.trim();
        if (!password) {
            return showMessage('Masukkan password terlebih dahulu.', 'error');
        }

        submitBtn.disabled = true;
        btnText.textContent = currentMode === 'protect' ? 'Mengenkripsi PDF...' : 'Membuka Password...';
        spinner.style.display = 'inline-block';
        hideMessage();

        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('mode', currentMode);
        formData.append('password', password);

        sendXhrForm({
            url: '/api/security',
            formData,
            onSuccess: (blob, filename) => {
                document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
                showResultCard({
                    title: currentMode === 'protect' ? 'PDF Berhasil Dikunci' : 'Password PDF Berhasil Dibuka',
                    meta: `${filename} • Ukuran: ${formatFileSize(blob.size)}`,
                    blob,
                    filename
                });
                saveHistory(`${currentMode === 'protect' ? 'Protect' : 'Unlock'}: ${selectedFile.name}`, filename, blob.size);
                document.getElementById('pdfPasswordInput').value = '';
                resetSelection();
                updateButtonLabel();
                spinner.style.display = 'none';
            },
            onError: (msg) => {
                showMessage(msg, 'error');
                submitBtn.disabled = false;
                updateButtonLabel();
                spinner.style.display = 'none';
            }
        });
    });
}
