const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { mergePdfs } = require('../services/merger');
const { cleanupFiles } = require('../middleware/cleanup');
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
        cb(null, 'merge-' + uniqueSuffix + ext);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: config.maxFileSize,
        files: 10
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files are allowed for merging.'));
        }
    }
});

router.post('/merge', upload.array('files', 10), async (req, res) => {
    const uploadedFiles = req.files || [];
    const filePaths = uploadedFiles.map(f => f.path);

    try {
        if (uploadedFiles.length < 2) {
            throw new Error('Please upload at least 2 PDF files to merge.');
        }

        const { fileTypeFromFile } = await import('file-type');
        for (const file of uploadedFiles) {
            const type = await fileTypeFromFile(file.path);
            if (!type || type.mime !== 'application/pdf') {
                throw new Error(`File "${file.originalname}" is not a valid PDF.`);
            }
        }

        const mergedBuffer = await mergePdfs(filePaths);

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="merged-${Date.now()}.pdf"`,
            'Content-Length': mergedBuffer.length
        });

        res.send(mergedBuffer);
        cleanupFiles(filePaths);

    } catch (error) {
        console.error('[Merge Error]:', error.message);
        if (filePaths.length > 0) {
            cleanupFiles(filePaths);
        }
        const statusCode = error.message.includes('valid PDF') || error.message.includes('at least 2') ? 400 : 500;
        res.status(statusCode).json({ error: error.message });
    }
});

module.exports = router;
