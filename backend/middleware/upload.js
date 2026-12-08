const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `product-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = new Map([
    ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png'], ['.webp', 'image/webp'], ['.gif', 'image/gif'],
  ]);
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.get(ext) === file.mimetype) cb(null, true);
  else cb(new Error('يُسمح فقط بصور JPG وPNG وWEBP وGIF بامتداد ونوع متطابقين'), false);
};

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter,
});

module.exports = upload;
