/**
 * Publishes the built installer (`release/WorkInstructions-Setup-<version>.exe`, `.blockmap`, `latest.yml`)
 * directly to GitHub Releases (`amyvibesato-prog/Work-Instructions`) using Node's built-in `fetch`,
 * so `git` / `gh` CLI is not required on the machine.
 *
 * Usage:
 *   $env:GH_TOKEN="ghp_..." ; node scripts/publish-release.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
const version = pkg.version;
const owner = pkg.build?.publish?.[0]?.owner || 'amyvibesato-prog';
const repo = pkg.build?.publish?.[0]?.repo || 'Work-Instructions';
const tag = `v${version}`;

const token = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '').trim();
const pruneOnly = process.argv.includes('--prune-only');
if (!token && !pruneOnly) {
  console.error(
    'Помилка: не вказано GH_TOKEN. Передайте персональний токен GitHub (з правом repo / contents:write).'
  );
  process.exit(1);
}

const headers = {
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'work-instructions-publisher',
};

async function ghJson(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { ...headers, ...(opts.headers || {}) },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${data?.message || text}`);
  }
  return data;
}

const releaseDir = path.join(root, 'release');
let release = null;

if (!pruneOnly) {
  // 1. Ensure repository has at least one commit if empty, then get or create release
  try {
    release = await ghJson(
      `https://api.github.com/repos/${owner}/${repo}/releases/tags/${tag}`
    );
    console.log(`Found existing release for ${tag} (id=${release.id})`);
  } catch {
    // Ensure repository has at least one commit if completely empty
    try {
      await ghJson(`https://api.github.com/repos/${owner}/${repo}/contents/README.md`);
    } catch {
      console.log('Repository has no README.md yet, creating initial commit...');
      const readmeContent = fs.existsSync(path.join(root, 'README.md'))
        ? fs.readFileSync(path.join(root, 'README.md'))
        : Buffer.from('# Work Instructions\n');
      await ghJson(
        `https://api.github.com/repos/${owner}/${repo}/contents/README.md`,
        {
          method: 'PUT',
          body: JSON.stringify({
            message: 'Initial commit',
            content: readmeContent.toString('base64'),
          }),
        }
      );
    }

    console.log(`Creating GitHub Release ${tag}...`);
    release = await ghJson(
      `https://api.github.com/repos/${owner}/${repo}/releases`,
      {
        method: 'POST',
        body: JSON.stringify({
          tag_name: tag,
          name: `Work Instructions v${version}`,
          body: `Оновлення до версії v${version}: додано покрокову інструкцію по користуванню додатком (6 кроків по основному функціоналу, особистих нотатках та важливих налаштуваннях), яка автоматично вмикається при першому запуску та доступна для повторного перегляду у вікні «Налаштування».`,
          draft: false,
          prerelease: false,
        }),
      }
    );
  }

  // 2. Upload assets: Setup.exe, Setup.exe.blockmap, latest.yml
  const filesToUpload = [
    `WorkInstructions-Setup-${version}.exe`,
    `WorkInstructions-Setup-${version}.exe.blockmap`,
    'latest.yml',
  ];

  const uploadBaseUrl = release.upload_url.replace(/\{\?name,label\}$/, '');

  for (const fileName of filesToUpload) {
    const fullPath = path.join(releaseDir, fileName);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Файл не знайдено: ${fullPath}`);
    }

    // Delete existing asset with same name if re-uploading
    const existingAsset = (release.assets || []).find((a) => a.name === fileName);
    if (existingAsset) {
      await ghJson(
        `https://api.github.com/repos/${owner}/${repo}/releases/assets/${existingAsset.id}`,
        { method: 'DELETE' }
      );
    }

    const buf = fs.readFileSync(fullPath);
    console.log(`Uploading ${fileName} (${(buf.length / 1024 / 1024).toFixed(2)} MB)...`);
    const uploaded = await ghJson(
      `${uploadBaseUrl}?name=${encodeURIComponent(fileName)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': fileName.endsWith('.yml')
            ? 'text/yaml'
            : 'application/octet-stream',
          'Content-Length': String(buf.length),
        },
        body: buf,
      }
    );
    console.log(`✓ Uploaded ${uploaded.name}`);
  }
}

// 3. Keep only the latest release + 1 previous version as backup (both locally in release/ and on GitHub Releases)
function compareSemverDesc(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pb[i] || 0) - (pa[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// 3a. Clean local release/ directory: keep only top 2 versions of WorkInstructions-Setup-<ver>.exe (.blockmap)
const allReleaseFiles = fs.readdirSync(releaseDir);
const setupVersions = Array.from(
  new Set(
    allReleaseFiles
      .map((f) => {
        const m = f.match(/^WorkInstructions-Setup-(\d+\.\d+\.\d+)\.exe$/);
        return m ? m[1] : null;
      })
      .filter(Boolean)
  )
).sort(compareSemverDesc);

const keptLocalVersions = new Set(setupVersions.slice(0, 2));
for (const f of allReleaseFiles) {
  const m = f.match(/^WorkInstructions-Setup-(\d+\.\d+\.\d+)\.exe(\.blockmap)?$/);
  if (m && !keptLocalVersions.has(m[1])) {
    fs.rmSync(path.join(releaseDir, f), { force: true });
    console.log(`🗑 Видалено старий локальний файл: ${f}`);
  }
  if (f === 'builder-debug.yml' || f === 'win-unpacked.tmp') {
    fs.rmSync(path.join(releaseDir, f), { recursive: true, force: true });
  }
}

// 3b. Clean GitHub Releases: keep only top 2 releases (latest + 1 previous backup)
if (token) {
  try {
    const allGhReleases = await ghJson(
      `https://api.github.com/repos/${owner}/${repo}/releases?per_page=50`
    );
    if (Array.isArray(allGhReleases) && allGhReleases.length > 2) {
      const sortedGh = [...allGhReleases].sort((a, b) =>
        compareSemverDesc(a.tag_name || '', b.tag_name || '')
      );
      const toDelete = sortedGh.slice(2);
      for (const oldRel of toDelete) {
        await ghJson(
          `https://api.github.com/repos/${owner}/${repo}/releases/${oldRel.id}`,
          { method: 'DELETE' }
        );
        if (oldRel.tag_name) {
          await ghJson(
            `https://api.github.com/repos/${owner}/${repo}/git/refs/tags/${oldRel.tag_name}`,
            { method: 'DELETE' }
          ).catch(() => {});
        }
        console.log(`🗑 Видалено старий GitHub-реліз: ${oldRel.tag_name}`);
      }
    }
  } catch (err) {
    console.warn('Не вдалося очистити старі релізи на GitHub:', err.message);
  }
}

if (release) {
  console.log(`\n✅ Реліз v${version} успішно опубліковано: ${release.html_url}`);
}
console.log(
  `📦 Збережені версії (актуальна + попередня як бекап): ${Array.from(keptLocalVersions).join(', ')}`
);
