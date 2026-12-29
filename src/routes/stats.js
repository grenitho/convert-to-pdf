const express = require('express');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const queue = require('../services/queue');
const config = require('../config');

const router = express.Router();

function checkBinary(cmd, args = ['--version']) {
    try {
        execFileSync(cmd, args, { stdio: 'ignore', timeout: 3000 });
        return true;
    } catch (_) {
        return false;
    }
}

router.get('/stats', (req, res) => {
    let freeDiskMB = null;
    try {
        if (typeof fs.statfsSync === 'function') {
            const stat = fs.statfsSync(config.uploadDir || '/tmp');
            freeDiskMB = Math.round((Number(stat.bavail) * Number(stat.bsize)) / (1024 * 1024));
        }
    } catch (_) {}

    const venvPython = path.join(__dirname, '..', '..', '.venv', 'bin', 'python');
    const memMB = Math.round(process.memoryUsage().rss / (1024 * 1024));

    res.json({
        status: 'online',
        uptimeSec: Math.round(process.uptime()),
        memoryRssMB: memMB,
        freeDiskMB,
        queue: {
            size: queue.size,
            pending: queue.pending
        },
        engines: {
            libreoffice: checkBinary('soffice', ['--version']),
            ghostscript: checkBinary('gs', ['--version']),
            qpdf: checkBinary('qpdf', ['--version']),
            pythonOffice: fs.existsSync(venvPython)
        }
    });
});

module.exports = router;
