let deleteTimerInterval = null;
let lastBlobUrl = null;
let lastDownloadFilename = null;

export function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

export function getFileTypeLabel(mimeType) {
    const typeMap = {
        'application/pdf': 'PDF Document',
        'application/msword': 'Word (.doc)',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word (.docx)',
        'application/vnd.oasis.opendocument.text': 'OpenDocument Text',
        'application/rtf': 'Rich Text',
        'text/plain': 'Plain Text',
        'application/vnd.ms-excel': 'Excel (.xls)',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel (.xlsx)',
        'application/vnd.oasis.opendocument.spreadsheet': 'OpenDocument Sheet',
        'text/csv': 'CSV Data',
        'application/vnd.ms-powerpoint': 'PowerPoint (.ppt)',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint (.pptx)',
        'application/vnd.oasis.opendocument.presentation': 'OpenDocument Slides',
        'image/jpeg': 'JPEG Image',
        'image/png': 'PNG Image',
        'image/bmp': 'BMP Image',
        'image/gif': 'GIF Image'
    };
    return typeMap[mimeType] || 'Dokumen';
}

export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

export function showMessage(text, type = 'info') {
    const messageArea = document.getElementById('messageArea');
    const messageText = document.getElementById('messageText');
    messageText.textContent = text;
    messageArea.className = `message-area ${type}`;
    messageArea.style.display = 'block';
}

export function hideMessage() {
    document.getElementById('messageArea').style.display = 'none';
}

export function showResultCard({ title, meta, blob, filename }) {
    if (lastBlobUrl) {
        window.URL.revokeObjectURL(lastBlobUrl);
    }
    lastBlobUrl = window.URL.createObjectURL(blob);
    lastDownloadFilename = filename;

    // Trigger download otomatis
    triggerDownload(lastBlobUrl, filename);

    // Tampilkan Result Card
    const card = document.getElementById('resultCard');
    document.getElementById('resultTitle').textContent = title;
    document.getElementById('resultMeta').textContent = meta;
    card.style.display = 'block';
}

export function hideResultCard() {
    document.getElementById('resultCard').style.display = 'none';
}

function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

export function initResultCardDownload() {
    const btn = document.getElementById('reDownloadBtn');
    btn.addEventListener('click', () => {
        if (lastBlobUrl && lastDownloadFilename) {
            triggerDownload(lastBlobUrl, lastDownloadFilename);
        }
    });
}

export function startDeleteTimer() {
    const deleteTimer = document.getElementById('deleteTimer');
    const timerCountdown = document.getElementById('timerCountdown');
    let timeLeft = 3600;
    deleteTimer.classList.add('visible');

    if (deleteTimerInterval) clearInterval(deleteTimerInterval);

    const render = () => {
        const mins = Math.floor(timeLeft / 60);
        const secs = timeLeft % 60;
        timerCountdown.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    render();
    deleteTimerInterval = setInterval(() => {
        timeLeft--;
        if (timeLeft <= 0) {
            stopDeleteTimer();
        } else {
            render();
        }
    }, 1000);
}

export function stopDeleteTimer() {
    if (deleteTimerInterval) {
        clearInterval(deleteTimerInterval);
        deleteTimerInterval = null;
    }
    document.getElementById('deleteTimer').classList.remove('visible');
}

export function initThemeAndStatus() {
    const themeToggle = document.getElementById('themeToggle');
    const moonIcon = document.getElementById('themeIconMoon');
    const sunIcon = document.getElementById('themeIconSun');

    const applyTheme = (theme) => {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            moonIcon.style.display = 'none';
            sunIcon.style.display = 'block';
        } else {
            document.documentElement.removeAttribute('data-theme');
            moonIcon.style.display = 'block';
            sunIcon.style.display = 'none';
        }
    };

    const savedTheme = localStorage.getItem('theme') || 'light';
    applyTheme(savedTheme);

    themeToggle.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const nextTheme = isDark ? 'light' : 'dark';
        localStorage.setItem('theme', nextTheme);
        applyTheme(nextTheme);
    });

    const offlineIndicator = document.getElementById('offlineIndicator');
    const updateOnlineStatus = () => {
        offlineIndicator.classList.toggle('visible', !navigator.onLine);
    };
    updateOnlineStatus();
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
}
