import { initThemeAndStatus, initResultCardDownload, hideMessage, hideResultCard, stopDeleteTimer } from './ui.js';
import { initHistory } from './history.js';
import { initConvertTool, initMergeTool, initCompressTool } from './tools.js';

// Prevent default browser drag behavior globally
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evt => {
    document.body.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
    }, false);
});

// Tab Navigation
const tabBtns = document.querySelectorAll('.tab-btn');
const sections = {
    convert: document.getElementById('convertSection'),
    merge: document.getElementById('mergeSection'),
    compress: document.getElementById('compressSection')
};

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const target = btn.getAttribute('data-target');
        Object.keys(sections).forEach(key => {
            sections[key].style.display = key === target ? 'block' : 'none';
        });

        hideMessage();
        hideResultCard();
        stopDeleteTimer();
    });
});

// Initialize Modules
initThemeAndStatus();
initResultCardDownload();
initHistory();
initConvertTool();
initMergeTool();
initCompressTool();

// PWA Service Worker
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}
