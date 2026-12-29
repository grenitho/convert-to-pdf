const express = require('express');
const path = require('path');
const config = require('./config');

const app = express();

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.json());

app.use('/api', require('./routes/convert'));
app.use('/api', require('./routes/merge'));
app.use('/api', require('./routes/compress'));
app.use('/api', require('./routes/security'));
app.use('/api', require('./routes/pdfToOffice'));
app.use('/api', require('./routes/stats'));

app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'Endpoint API tidak ditemukan' });
    }
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use((err, req, res, next) => {
    console.error('[Global Error]', err.stack || err);
    
    const message = config.nodeEnv === 'production' 
        ? 'Terjadi kesalahan pada server' 
        : err.message;

    res.status(err.status || 500).json({ error: message });
});

app.listen(config.port, '127.0.0.1', () => {
    console.log(`[Server] Backend berjalan di 127.0.0.1:${config.port} | Mode: ${config.nodeEnv}`);
});
