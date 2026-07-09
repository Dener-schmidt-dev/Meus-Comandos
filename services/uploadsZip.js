const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');
const util = require('util');
const { UPLOADS_DIR } = require('../config/upload');

const execFileAsync = util.promisify(execFile);

const MAX_ZIP_BYTES = 2 * 1024 * 1024 * 1024;

function log(msg) {
  console.log('[Uploads Zip] ' + msg);
}

function warn(msg) {
  console.warn('[Uploads Zip] ' + msg);
}

function folderSize(dir) {
  if (!fs.existsSync(dir)) return 0;
  var total = 0;
  var entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.forEach(function(entry) {
    var full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += folderSize(full);
    } else if (entry.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch (err) {}
    }
  });
  return total;
}

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  var count = 0;
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function(entry) {
    var full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full);
    else if (entry.isFile()) count++;
  });
  return count;
}

function isEmptyUploads() {
  return countFiles(UPLOADS_DIR) === 0;
}

async function createZip(uploadsDir, zipPath) {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  var size = folderSize(uploadsDir);
  if (size === 0) {
    return { skipped: true, reason: 'empty', size: 0 };
  }
  if (size > MAX_ZIP_BYTES) {
    throw new Error('Pasta uploads muito grande (' + Math.round(size / (1024 * 1024)) + ' MB). Limite: 2 GB');
  }

  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  log('Compactando ' + path.basename(uploadsDir) + ' (' + Math.round(size / (1024 * 1024)) + ' MB)…');

  if (process.platform === 'win32') {
    var src = uploadsDir.replace(/'/g, "''");
    var dest = zipPath.replace(/'/g, "''");
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      "Compress-Archive -LiteralPath '" + src + "' -DestinationPath '" + dest + "' -Force"
    ], { maxBuffer: 50 * 1024 * 1024 });
  } else {
    await execFileAsync('tar', ['-a', '-cf', zipPath, '-C', path.dirname(uploadsDir), path.basename(uploadsDir)], {
      maxBuffer: 50 * 1024 * 1024
    });
  }

  var zipSize = fs.statSync(zipPath).size;
  log('ZIP criado: ' + path.basename(zipPath) + ' (' + Math.round(zipSize / 1024) + ' KB)');
  return { skipped: false, size: zipSize, path: zipPath };
}

function clearDirectory(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    return;
  }
  fs.readdirSync(dir).forEach(function(name) {
    var full = path.join(dir, name);
    fs.rmSync(full, { recursive: true, force: true });
  });
}

function extractZip(zipPath, uploadsDir) {
  if (!fs.existsSync(zipPath)) {
    throw new Error('Arquivo ZIP não encontrado');
  }

  var parent = path.dirname(uploadsDir);
  var tempDir = path.join(parent, '_uploads_restore_' + Date.now());
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    if (process.platform === 'win32') {
      execFileSync('powershell.exe', [
        '-NoProfile',
        '-Command',
        "Expand-Archive -LiteralPath '" + zipPath.replace(/'/g, "''") + "' -DestinationPath '" + tempDir.replace(/'/g, "''") + "' -Force"
      ], { stdio: 'pipe', maxBuffer: 50 * 1024 * 1024 });
    } else {
      fs.mkdirSync(tempDir, { recursive: true });
      execFileSync('tar', ['-xf', zipPath, '-C', tempDir], { stdio: 'pipe', maxBuffer: 50 * 1024 * 1024 });
    }

    var extractedRoot = path.join(tempDir, 'uploads');
    if (!fs.existsSync(extractedRoot)) {
      extractedRoot = tempDir;
    }

    clearDirectory(uploadsDir);
    fs.mkdirSync(uploadsDir, { recursive: true });

    fs.readdirSync(extractedRoot).forEach(function(name) {
      var src = path.join(extractedRoot, name);
      var dest = path.join(uploadsDir, name);
      fs.renameSync(src, dest);
    });

    log('Uploads restaurados de ' + path.basename(zipPath));
    return { success: true };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (err) {}
  }
}

function backupSuffixFromJson(filename) {
  if (!filename || filename.indexOf('backup_') !== 0) return null;
  return filename.replace(/^backup_/, '').replace(/\.json$/i, '');
}

function uploadsZipNameFromBackupJson(filename) {
  var suffix = backupSuffixFromJson(filename);
  return suffix ? 'uploads_' + suffix + '.zip' : null;
}

function getUploadsInfo() {
  var size = folderSize(UPLOADS_DIR);
  var files = countFiles(UPLOADS_DIR);
  return {
    path: UPLOADS_DIR,
    size: size,
    fileCount: files,
    empty: files === 0,
    sizeLabel: formatSize(size)
  };
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

module.exports = {
  createZip: createZip,
  extractZip: extractZip,
  folderSize: folderSize,
  countFiles: countFiles,
  isEmptyUploads: isEmptyUploads,
  getUploadsInfo: getUploadsInfo,
  uploadsZipNameFromBackupJson: uploadsZipNameFromBackupJson,
  backupSuffixFromJson: backupSuffixFromJson,
  UPLOADS_DIR: UPLOADS_DIR,
  MAX_ZIP_BYTES: MAX_ZIP_BYTES
};
