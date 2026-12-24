import fs from 'node:fs';
import path from 'node:path';
import archiver from 'archiver';

export function streamExtensionZip(res, baseUrl) {
  const extDir = path.join(process.cwd(), 'extension');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="atelier-chrome-extension.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => {
    console.error('[zip] error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Failed to bundle extension' });
  });
  archive.pipe(res);

  const safeBaseUrl = String(baseUrl || '').replace(/\/+$/, '');

  const walk = (dir, prefix = '') => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const zipPath = path.posix.join(prefix, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, zipPath);
      } else if (zipPath === 'config.js') {
        const stamped = `// Auto-configured by ATELIER download\nself.ATELIER_CONFIG = {\n  DEFAULT_API_BASE: ${JSON.stringify(safeBaseUrl)}\n};\n`;
        archive.append(stamped, { name: zipPath });
      } else {
        archive.file(fullPath, { name: zipPath });
      }
    }
  };

  walk(extDir);
  archive.finalize();
}
