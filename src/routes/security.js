const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { cleanupFiles } = require('../middleware/cleanup');
const queue = require('../services/queue');
const config = require('../config');

const router = express.Router();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadPath = config.uploadDir;
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, 'sec-' + uniqueSuffix + ext);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: config.maxFileSize,
        files: 1
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
            cb(null, true);
        } else {
            cb(new Error('Hanya file PDF yang diizinkan.'));
        }
    }
});

function runQpdf(args) {
    return new Promise((resolve, reject) => {
        execFile('qpdf', args, { timeout: 60000 }, (error, stdout, stderr) => {
            // qpdf exit code 3 adalah warning non-fatal (output tetap valid)
            if (error && error.code !== 3) {
                const msg = (stderr || error.message || '').toLowerCase();
                if (msg.includes('invalid password')) {
                    return reject(new Error('Password PDF salah. Pastikan password saat ini benar.'));
                }
                return reject(new Error('Gagal memproses keamanan PDF. Pastikan file tidak rusak.'));
            }
            resolve();
        });
    });
}

router.post('/security', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ error: 'Tidak ada file PDF yang diunggah.' });
    }

    const mode = req.body.mode; // 'protect' atau 'unlock'
    const password = (req.body.password || '').trim();

    if (!['protect', 'unlock'].includes(mode)) {
        cleanupFiles([file.path]);
        return res.status(400).json({ error: 'Mode keamanan tidak valid.' });
    }
    if (!password) {
        cleanupFiles([file.path]);
        return res.status(400).json({ error: 'Password wajib diisi.' });
    }

    const inputPath = file.path;
    const outputDir = config.convertedDir;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const outputPath = path.join(outputDir, file.filename.replace('sec-', `${mode}-`));

    try {
        const { fileTypeFromFile } = await import('file-type');
        const type = await fileTypeFromFile(inputPath);
        if (!type || type.mime !== 'application/pdf') {
            cleanupFiles([inputPath]);
            return res.status(400).json({ error: 'File yang diunggah bukan PDF yang valid.' });
        }

        const qpdfArgs = mode === 'protect'
            ? ['--encrypt', password, password, '256', '--', inputPath, outputPath]
            : [`--password=${password}`, '--decrypt', inputPath, outputPath];

        await queue.add(async () => {
            await runQpdf(qpdfArgs);
        });

        if (!fs.existsSync(outputPath)) {
            throw new Error('Gagal menghasilkan file PDF output.');
        }

        const originalName = path.basename(file.originalname, path.extname(file.originalname));
        const suffix = mode === 'protect' ? 'protected' : 'unlocked';

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${originalName}-${suffix}.pdf"`,
        });

        const stream = fs.createReadStream(outputPath);
        stream.pipe(res);

        stream.on('end', () => cleanupFiles([inputPath, outputPath]));
        stream.on('error', () => cleanupFiles([inputPath, outputPath]));

    } catch (error) {
        console.error('[Security Error]:', error.message);
        cleanupFiles([inputPath, outputPath]);
        const isClientErr = error.message.includes('Password') || error.message.includes('valid');
        res.status(isClientErr ? 400 : 500).json({ error: error.message });
    }
});

module.exports = router;
