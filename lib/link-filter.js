const fs = require("fs");
const path = require("path");

const MEDIA_EXTENSIONS = { audio: [".mp3"], video: [".mp4", ".mkv", ".webm"] };

function videoIdOf(line) {
  try {
    const url = new URL(line);
    const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
    const id = host === "youtu.be"
      ? url.pathname.split("/")[1]
      : host === "youtube.com" ? url.searchParams.get("v") || (url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/) || [])[1] : "";
    return /^[\w-]{11}$/.test(id || "") ? id : "";
  } catch {
    return "";
  }
}

// NFKC turns yt-dlp's full-width filename substitutes (： ｜ ？) back into plain characters.
function normalizeTitle(title) {
  return String(title || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

// Files are saved as "<title, max 200 bytes> [<id>].<ext>"; older or hand-copied files may lack the id.
// Subfolders count too (one per search keyword).
function scanFolders(directories, mode) {
  const ids = new Set();
  const titles = [];
  const names = [];
  for (const directory of new Set(directories)) {
    try {
      names.push(...fs.readdirSync(directory, { recursive: true }).map((name) => path.basename(String(name))));
    } catch { /* missing folder: nothing downloaded yet */ }
  }
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!MEDIA_EXTENSIONS[mode].includes(ext)) continue;
    const base = name.slice(0, -ext.length);
    const match = base.match(/^(.*) \[([\w-]{11})\]$/);
    if (match) ids.add(match[2]);
    const raw = match ? match[1] : base;
    titles.push({ title: normalizeTitle(raw), truncated: Buffer.byteLength(raw) >= 190 });
  }
  return { ids, titles };
}

function titleOnDisk(title, folderTitles) {
  const wanted = normalizeTitle(title);
  return Boolean(wanted) && folderTitles.some((file) => file.title === wanted || (file.truncated && file.title && wanted.startsWith(file.title)));
}

async function fetchTitle(id) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) return "";
  return (await response.json()).title || "";
}

// Removes repeated links (same video id) and links whose video is already in `directories`,
// matched by id in the filename or, failing that, by title. A title lookup that fails keeps the link.
async function filterLinks({ contents, directories, mode, getTitle = fetchTitle }) {
  const { ids: folderIds, titles: folderTitles } = scanFolders(directories, mode);
  const seen = new Set();
  const kept = [];
  const toCheck = [];
  let duplicates = 0;
  let existing = 0;

  for (const line of String(contents || "").split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
    const id = videoIdOf(line);
    const key = id || line;
    if (seen.has(key)) { duplicates += 1; continue; }
    seen.add(key);
    if (id && folderIds.has(id)) { existing += 1; continue; }
    const entry = { line, id, drop: false };
    kept.push(entry);
    if (id && folderTitles.length) toCheck.push(entry);
  }

  // shortcut: 8 lookups at a time, one request per link; fine for lists of a few hundred.
  for (let index = 0; index < toCheck.length; index += 8) {
    await Promise.all(toCheck.slice(index, index + 8).map(async (entry) => {
      const title = await getTitle(entry.id).catch(() => "");
      if (titleOnDisk(title, folderTitles)) entry.drop = true;
    }));
  }
  existing += toCheck.filter((entry) => entry.drop).length;

  return { contents: kept.filter((entry) => !entry.drop).map((entry) => entry.line).join("\n"), duplicates, existing };
}

module.exports = { filterLinks, normalizeTitle };
