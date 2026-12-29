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
        cb(null, 'p2o-' + uniqueSuffix + ext);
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

function getPythonExecutable() {
    const venvLinux = path.join(__dirname, '..', '..', '.venv', 'bin', 'python');
    const venvWin = path.join(__dirname, '..', '..', '.venv', 'Scripts', 'python.exe');
    if (fs.existsSync(venvLinux)) return venvLinux;
    if (fs.existsSync(venvWin)) return venvWin;
    return 'python3';
}

function runPythonConverter(format, inputPath, outputPath) {
    return new Promise((resolve, reject) => {
        const pyBin = getPythonExecutable();
        const scriptPath = path.join(__dirname, '..', 'scripts', 'pdf_converter.py');

        execFile(pyBin, [scriptPath, format, inputPath, outputPath], { timeout: 180000 }, (error, stdout, stderr) => {
            if (error) {
                const errText = (stderr || error.message || '').trim();
                if (errText.includes('ERR_SCANNED_PDF:')) {
                    return reject(new Error(errText.split('ERR_SCANNED_PDF:')[1].trim()));
                }
                if (errText.includes('ERR_EMPTY_TABLE:')) {
                    return reject(new Error(errText.split('ERR_EMPTY_TABLE:')[1].trim()));
                }
                console.error('[PDF-to-Office Error]:', errText);
                return reject(new Error('Gagal mengonversi PDF. Pastikan file tidak terenkripsi password atau rusak.'));
            }
            resolve();
        });
    });
}

router.post('/pdf-to-office', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ error: 'Tidak ada file PDF yang diunggah.' });
    }

    const format = (req.body.format || '').toLowerCase();
    if (!['docx', 'xlsx'].includes(format)) {
        cleanupFiles([file.path]);
        return res.status(400).json({ error: 'Format tujuan harus docx atau xlsx.' });
    }

    const inputPath = file.path;
    const outputDir = config.convertedDir;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const baseOutName = path.basename(file.filename, path.extname(file.filename)).replace('p2o-', 'office-');
    const outputPath = path.join(outputDir, `${baseOutName}.${format}`);

    try {
        const { fileTypeFromFile } = await import('file-type');
        const type = await fileTypeFromFile(inputPath);
        if (!type || type.mime !== 'application/pdf') {
            cleanupFiles([inputPath]);
            return res.status(400).json({ error: 'File yang diunggah bukan PDF yang valid.' });
        }

        await queue.add(async () => {
            await runPythonConverter(format, inputPath, outputPath);
        });

        if (!fs.existsSync(outputPath)) {
            throw new Error('Gagal menghasilkan file output.');
        }

        const originalName = path.basename(file.originalname, path.extname(file.originalname));
        const mimeMap = {
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        };

        res.set({
            'Content-Type': mimeMap[format],
            'Content-Disposition': `attachment; filename="${originalName}.${format}"`
        });

        const stream = fs.createReadStream(outputPath);
        stream.pipe(res);

        stream.on('end', () => cleanupFiles([inputPath, outputPath]));
        stream.on('error', () => cleanupFiles([inputPath, outputPath]));

    } catch (error) {
        cleanupFiles([inputPath, outputPath]);
        const isClientErr = error.message.includes('scan') || error.message.includes('tabel') || error.message.includes('valid');
        res.status(isClientErr ? 400 : 500).json({ error: error.message });
    }
});

module.exports = router;
