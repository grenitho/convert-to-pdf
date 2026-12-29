import { escapeHtml, formatFileSize } from './ui.js';

export function initHistory() {
    const historyToggle = document.getElementById('historyToggle');
    const historyContent = document.getElementById('historyContent');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');

    renderHistory();

    historyToggle.addEventListener('click', () => {
        historyToggle.classList.toggle('expanded');
        historyContent.classList.toggle('expanded');
    });

    clearHistoryBtn.addEventListener('click', () => {
        if (confirm('Hapus semua riwayat aktivitas lokal?')) {
            localStorage.removeItem('conversionHistory');
            renderHistory();
        }
    });
}

export function saveHistory(actionLabel, outputName, fileSize) {
    const history = JSON.parse(localStorage.getItem('conversionHistory') || '[]');
    history.unshift({
        originalName: actionLabel,
        pdfName: outputName,
        fileSize: fileSize,
        timestamp: new Date().toISOString()
    });
    if (history.length > 20) history.splice(20);
    localStorage.setItem('conversionHistory', JSON.stringify(history));
    renderHistory();
}

export function renderHistory() {
    const historyList = document.getElementById('historyList');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const history = JSON.parse(localStorage.getItem('conversionHistory') || '[]');

    if (history.length === 0) {
        historyList.innerHTML = '<li class="history-empty">Belum ada riwayat pemrosesan file</li>';
        clearHistoryBtn.style.display = 'none';
        return;
    }

    clearHistoryBtn.style.display = 'block';
    historyList.innerHTML = history.map(entry => {
        const date = new Date(entry.timestamp);
        const formattedDate = date.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });

        return `
            <li class="history-item">
                <div class="history-item-info">
                    <span class="history-item-name">${escapeHtml(entry.originalName)} → ${escapeHtml(entry.pdfName)}</span>
                    <span class="history-item-date">${formattedDate} • ${formatFileSize(entry.fileSize)}</span>
                </div>
            </li>
        `;
    }).join('');
}
