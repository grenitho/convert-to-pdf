const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { compressPdf } = require('../services/compressor');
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
        cb(null, 'compress-' + uniqueSuffix + ext);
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
            cb(new Error('Only PDF files are allowed for compression.'));
        }
    }
});

router.post('/compress', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ error: 'No file uploaded.' });
    }

    const inputPath = file.path;
    const outputDir = config.convertedDir;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const outputPath = path.join(outputDir, file.filename.replace('compress-', 'compressed-'));

    try {
        const { fileTypeFromFile } = await import('file-type');
        const type = await fileTypeFromFile(inputPath);
        if (!type || type.mime !== 'application/pdf') {
            cleanupFiles([inputPath]);
            return res.status(400).json({ error: 'Uploaded file is not a valid PDF.' });
        }

        await queue.add(async () => {
            await compressPdf(inputPath, outputPath);
        });

        if (!fs.existsSync(outputPath)) {
            throw new Error('Compression failed to produce output file.');
        }

        const originalName = path.basename(file.originalname, path.extname(file.originalname));
        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${originalName}-compressed.pdf"`,
        });

        const stream = fs.createReadStream(outputPath);
        stream.pipe(res);

        stream.on('end', () => cleanupFiles([inputPath, outputPath]));
        stream.on('error', () => cleanupFiles([inputPath, outputPath]));

    } catch (error) {
        console.error('[Compress Error]:', error.message);
        cleanupFiles([inputPath, outputPath]);
        const statusCode = error.message.includes('not a valid PDF') ? 400 : 500;
        res.status(statusCode).json({ error: error.message });
    }
});

module.exports = router;
