import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

const uploadsDir = path.resolve(__dirname, '..', 'uploads');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const nomeSeguro = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, nomeSeguro);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
});