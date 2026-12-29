const fs = require('fs');

function deleteFile(filePath) {
    if (!filePath) return;
    
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            console.log(`[Cleanup] File berhasil dihapus: ${filePath}`);
        }
    } catch (error) {
        if (error.code === 'EBUSY') {
            console.warn(`[Cleanup] File terkunci, mencoba ulang dalam 2 detik: ${filePath}`);
            setTimeout(() => {
                try {
                    if (fs.existsSync(filePath)) {
                        fs.unlinkSync(filePath);
                        console.log(`[Cleanup] File berhasil dihapus (retry): ${filePath}`);
                    }
                } catch (retryError) {
                    console.error(`[Cleanup] Gagal menghapus file setelah retry ${filePath}:`, retryError.message);
                }
            }, 2000);
        } else {
            console.error(`[Cleanup] Gagal menghapus file ${filePath}:`, error.message);
        }
    }
}

function cleanupFiles(target) {
    if (Array.isArray(target)) {
        target.forEach(filePath => deleteFile(filePath));
        return;
    }
    if (target && target.file && target.file.path) {
        deleteFile(target.file.path);
    }
    if (target && target.convertedPdfPath) {
        deleteFile(target.convertedPdfPath);
    }
}

function scheduleCleanup(req, res) {
    let cleaned = false;

    const doCleanup = () => {
        if (cleaned) return;
        cleaned = true;

        setTimeout(() => {
            cleanupFiles(req);
        }, 3000);
    };

    res.on('finish', doCleanup);
    res.on('close', doCleanup);
}

module.exports = {
    scheduleCleanup,
    cleanupFiles,
    deleteFile
};
