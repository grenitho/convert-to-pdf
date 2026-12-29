require('dotenv').config();

const config = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 41943040, // Default 40MB
  uploadDir: process.env.UPLOAD_DIR || './tmp/uploads',
  convertedDir: process.env.CONVERTED_DIR || './tmp/converted',
  conversionTimeout: parseInt(process.env.CONVERSION_TIMEOUT, 10) || 120000,
};

module.exports = config;
