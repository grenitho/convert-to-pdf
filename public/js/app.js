import { initThemeAndStatus, initResultCardDownload, showMessage, hideMessage, hideResultCard, stopDeleteTimer } from './ui.js';
import { initHistory } from './history.js';
import { initConvertTool, initMergeTool, initCompressTool } from './tools.js';
import { initOrganizeTool } from './organizer.js';
import { initSecurityTool } from './security.js';

['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evt => {
    document.body.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
    }, false);
});

function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const sections = {
        convert: document.getElementById('convertSection'),
        merge: document.getElementById('mergeSection'),
        organize: document.getElementById('organizeSection'),
        compress: document.getElementById('compressSection'),
        security: document.getElementById('securitySection')
    };

    const switchTab = (target) => {
        tabBtns.forEach(b => b.classList.toggle('active', b.getAttribute('data-target') === target));
        Object.keys(sections).forEach(key => {
            if (sections[key]) {
                sections[key].style.display = key === target ? 'block' : 'none';
            }
        });
        const badge = document.getElementById('resultBadge');
        if (badge) badge.textContent = 'Auto-hapus server aktif';
        hideMessage();
        hideResultCard();
        stopDeleteTimer();
    };

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            switchTab(btn.getAttribute('data-target'));
        });
    });

    return switchTab;
}

async function handleIncomingSharedFiles(switchTab) {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1' || !('caches' in window)) return;

    try {
        const cache = await caches.open('convert-to-pdf-share-v1');
        const metaRes = await cache.match('/__shared_meta');
        if (!metaRes) return;

        const meta = await metaRes.json();
        const files = [];
        for (const item of meta) {
            const fileRes = await cache.match(item.key);
            if (fileRes) {
                const blob = await fileRes.blob();
                const name = decodeURIComponent(fileRes.headers.get('X-File-Name') || item.name);
                files.push(new File([blob], name, { type: item.type || blob.type }));
            }
        }

        await caches.delete('convert-to-pdf-share-v1');
        window.history.replaceState({}, document.title, '/');

        if (files.length === 0) return;

        const dt = new DataTransfer();
        files.forEach(f => dt.items.add(f));

        const allPdf = files.every(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
        if (files.length >= 2 && allPdf) {
            switchTab('merge');
            const mergeInput = document.getElementById('mergeFileInput');
            mergeInput.files = dt.files;
            mergeInput.dispatchEvent(new Event('change'));
        } else {
            switchTab('convert');
            const fileInput = document.getElementById('fileInput');
            fileInput.files = dt.files;
            fileInput.dispatchEvent(new Event('change'));
        }
    } catch (err) {
        console.error('[Share Target Read Error]:', err);
    }
}

function initServerHealthBadge() {
    const badge = document.querySelector('.brand-badge');
    if (!badge) return;
    badge.style.cursor = 'pointer';
    badge.title = 'Klik untuk cek status engine & kapasitas server';

    badge.addEventListener('click', async () => {
        try {
            const res = await fetch('/api/stats');
            if (!res.ok) throw new Error();
            const data = await res.json();
            const eng = data.engines || {};
            const activeEngines = [
                eng.libreoffice ? 'LibreOffice' : null,
                eng.ghostscript ? 'Ghostscript' : null,
                eng.qpdf ? 'QPDF' : null,
                eng.pythonOffice ? 'Python(DOCX/XLSX)' : null
            ].filter(Boolean).join(', ');

            showMessage(
                `Server Online • RAM App: ${data.memoryRssMB}MB • Sisa Disk: ${data.freeDiskMB ?? '?'}MB • Antrean: ${data.queue?.pending ?? 0} aktif | Engine: ${activeEngines}`,
                'info'
            );
        } catch (_) {
            showMessage('Tidak dapat mengambil status server saat ini.', 'error');
        }
    });
}

initThemeAndStatus();
initResultCardDownload();
const switchTab = initTabs();
initHistory();
initConvertTool();
initMergeTool();
initCompressTool();
initOrganizeTool();
initSecurityTool();
initServerHealthBadge();
handleIncomingSharedFiles(switchTab);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}
