// Local storage backend: data/schedule.json, with a timestamped backup of the previous version on every save.
const fs = require('fs');
const path = require('path');

// SCHEDULE_DATA_FILE lets tests run against a copy instead of the real data.
const DATA_FILE = process.env.SCHEDULE_DATA_FILE || path.join(__dirname, '..', '..', 'data', 'schedule.json');
const BACKUP_DIR = path.join(path.dirname(DATA_FILE), 'backups');
const MAX_BACKUPS = 50;

function readSync() {
  // First run: start from the made-up sample family.
  if (!fs.existsSync(DATA_FILE)) {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', '..', 'sample', 'schedule.json'), DATA_FILE);
  }
  return { data: JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')), version: 0 };
}

function writeSync(data) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  if (fs.existsSync(DATA_FILE)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, `schedule-${stamp}.json`));
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('schedule-')).sort();
    for (const f of old.slice(0, Math.max(0, old.length - MAX_BACKUPS))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  }
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

// Backend interface: read() -> { data, version }, write(data, version, who). Only one process writes this file, so no version check.
module.exports = { read: async () => readSync(), write: async (data) => writeSync(data), readSync, writeSync };
