// "Download backup": saves a copy of all the data as a JSON file (a small link at the bottom of every page).
import { api, toast } from './helpers.js';

export function setupBackupLink(link) {
  link.addEventListener('click', async () => {
    try {
      const data = await api('GET', '/api/export');
      const file = document.createElement('a');
      file.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      file.download = `schedule-backup-${new Date().toISOString().slice(0, 10)}.json`;
      file.click();
      URL.revokeObjectURL(file.href);
    } catch (err) { toast(err.message); }
  });
}
