const fs = require('fs');
const path = require('path');
const multer = require('multer');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const VIDEOS_DIR = path.join(UPLOADS_DIR, 'videos');
const IMAGES_DIR = path.join(UPLOADS_DIR, 'images');
const DOCS_DIR = path.join(UPLOADS_DIR, 'docs');

[UPLOADS_DIR, VIDEOS_DIR, IMAGES_DIR, DOCS_DIR].forEach(function(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

function videoStorage() {
  return multer.diskStorage({
    destination: function(req, file, cb) {
      cb(null, VIDEOS_DIR);
    },
    filename: function(req, file, cb) {
      var ext = path.extname(file.originalname) || '.mp4';
      cb(null, 'video_' + Date.now() + ext);
    }
  });
}

function imageStorage() {
  return multer.diskStorage({
    destination: function(req, file, cb) {
      cb(null, IMAGES_DIR);
    },
    filename: function(req, file, cb) {
      var ext = path.extname(file.originalname) || '.png';
      cb(null, 'img_' + Date.now() + ext);
    }
  });
}

var uploadVideo = multer({
  storage: videoStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: function(req, file, cb) {
    if (file.mimetype && file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas arquivos de vídeo são permitidos'));
    }
  }
});

var uploadImage = multer({
  storage: imageStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: function(req, file, cb) {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Apenas imagens são permitidas'));
    }
  }
});

function docStorage() {
  return multer.diskStorage({
    destination: function(req, file, cb) {
      cb(null, DOCS_DIR);
    },
    filename: function(req, file, cb) {
      var ext = path.extname(file.originalname) || '.docx';
      cb(null, 'cust_' + Date.now() + ext);
    }
  });
}

var uploadDoc = multer({
  storage: docStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: function(req, file, cb) {
    var ok = /\.(docx|pdf|doc)$/i.test(file.originalname) ||
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ok) cb(null, true);
    else cb(new Error('Apenas documentos DOCX, DOC ou PDF são permitidos'));
  }
});

module.exports = {
  uploadVideo,
  uploadImage,
  uploadDoc,
  UPLOADS_DIR,
  VIDEOS_DIR,
  IMAGES_DIR,
  DOCS_DIR
};
