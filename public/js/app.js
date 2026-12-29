import { initThemeAndStatus, initResultCardDownload, hideMessage, hideResultCard, stopDeleteTimer } from './ui.js';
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

const tabBtns = document.querySelectorAll('.tab-btn');
const sections = {
    convert: document.getElementById('convertSection'),
    merge: document.getElementById('mergeSection'),
    organize: document.getElementById('organizeSection'),
    compress: document.getElementById('compressSection'),
    security: document.getElementById('securitySection')
};

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const target = btn.getAttribute('data-target');
        Object.keys(sections).forEach(key => {
            sections[key].style.display = key === target ? 'block' : 'none';
        });

        document.getElementById('resultBadge').textContent = 'Auto-hapus server aktif';
        hideMessage();
        hideResultCard();
        stopDeleteTimer();
    });
});

initThemeAndStatus();
initResultCardDownload();
initHistory();
initConvertTool();
initMergeTool();
initOrganizeTool();
initCompressTool();
initSecurityTool();

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}
