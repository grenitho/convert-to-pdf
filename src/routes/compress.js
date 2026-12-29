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
        cb(null, 'comp-' + uniqueSuffix + ext);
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
            cb(new Error('Hanya file PDF yang diperbolehkan untuk kompresi.'));
        }
    }
});

const VALID_PRESETS = {
    screen: '/screen',   // 72 DPI - Ukuran terkecil
    ebook: '/ebook',     // 150 DPI - Seimbang (Default)
    printer: '/printer'  // 300 DPI - Kualitas tinggi
};

function compressWithGhostscript(inputPath, outputPath, preset) {
    return new Promise((resolve, reject) => {
        const args = [
            '-sDEVICE=pdfwrite',
            '-dCompatibilityLevel=1.4',
            `-dPDFSETTINGS=${preset}`,
            '-dNOPAUSE',
            '-dQUIET',
            '-dBATCH',
            `-sOutputFile=${outputPath}`,
            inputPath
        ];

        execFile('gs', args, { timeout: 120000 }, (error, stdout, stderr) => {
            if (error) {
                console.error(`[Ghostscript Error]: ${stderr || error.message}`);
                return reject(new Error('Gagal mengompres PDF. Pastikan file tidak terenkripsi password.'));
            }
            resolve();
        });
    });
}

router.post('/compress', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ error: 'Tidak ada file PDF yang diunggah.' });
    }

    const levelKey = (req.body.level || 'ebook').toLowerCase();
    const gsPreset = VALID_PRESETS[levelKey] || VALID_PRESETS.ebook;

    const inputPath = file.path;
    const outputDir = config.convertedDir;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const outputPath = path.join(outputDir, file.filename.replace('comp-', 'compressed-'));

    try {
        const { fileTypeFromFile } = await import('file-type');
        const type = await fileTypeFromFile(inputPath);
        if (!type || type.mime !== 'application/pdf') {
            cleanupFiles([inputPath]);
            return res.status(400).json({ error: 'File yang diunggah bukan merupakan dokumen PDF yang valid.' });
        }

        await queue.add(async () => {
            await compressWithGhostscript(inputPath, outputPath, gsPreset);
        });

        if (!fs.existsSync(outputPath)) {
            throw new Error('Gagal menghasilkan file PDF terkompresi.');
        }

        const originalName = path.basename(file.originalname, path.extname(file.originalname));
        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${originalName}-compressed.pdf"`,
        });

        const stream = fs.createReadStream(outputPath);
        stream.pipe(res);

        stream.on('end', () => {
            cleanupFiles([inputPath, outputPath]);
        });

        stream.on('error', (err) => {
            console.error('[Stream Error]:', err);
            cleanupFiles([inputPath, outputPath]);
        });

    } catch (error) {
        console.error('[Compress Error]:', error.message);
        cleanupFiles([inputPath, outputPath]);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
