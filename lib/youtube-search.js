// YouTube search shared by the desktop shell (desktop-main.js) and the CLI (1.js).
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

// yt-search enables its own debug logging when process.env.debug is set, so hide
// that variable while the module loads.
const debugValue = process.env.debug;
delete process.env.debug;
const yts = require("yt-search");
if (debugValue !== undefined) process.env.debug = debugValue;

// YouTube writes ages both long ("3 days ago", "3 ngày trước") and short
// ("3d ago", "2mo ago", "Streamed 5h ago").
const UNITS = [
  [/^(s|secs?|seconds?|giây)$/, 1_000],
  [/^(m|mins?|minutes?|phút)$/, 60_000],
  [/^(h|hrs?|hours?|giờ)$/, 3_600_000],
  [/^(d|days?|ngày)$/, 86_400_000],
  [/^(w|wks?|weeks?|tuần)$/, 604_800_000],
  [/^(mo|mos|months?|tháng)$/, 2_629_800_000],
  [/^(y|yrs?|years?|năm)$/, 31_557_600_000],
];

// Turns yt-search's upload age into milliseconds so newer uploads can be listed
// first. Unknown values sort last.
function videoAgeMs(ago) {
  const text = String(ago || "").trim().toLowerCase();
  if (!text) return Number.POSITIVE_INFINITY;
  if (/^(just now|vừa xong|mới đăng|mới phát hành)$/.test(text)) return 0;
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*(\p{L}+)/u);
  const unit = match && UNITS.find(([pattern]) => pattern.test(match[2]));
  if (!unit) return Number.POSITIVE_INFINITY;
  const amount = Number.parseFloat(match[1].replace(",", "."));
  return Number.isFinite(amount) ? amount * unit[1] : Number.POSITIVE_INFINITY;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  const mmss = `${Math.floor((s % 3600) / 60)}:${String(s % 60).padStart(2, "0")}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss.padStart(5, "0")}` : mmss;
}

// yt-search stops at about 20 videos, so larger searches ask yt-dlp ("ytsearchN:"), ~6 s for 100.
function searchWithYtDlp(query, limit, ytDlpPath) {
  return new Promise((resolve, reject) => {
    execFile(ytDlpPath, ["--flat-playlist", "--no-warnings", "-J", `ytsearch${limit}:${query}`], {
      windowsHide: true,
      timeout: 180_000,
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
    }, (error, stdout) => {
      if (error) return reject(new Error(`Tìm bằng yt-dlp lỗi: ${error.message}`));
      try {
        resolve((JSON.parse(stdout).entries || []).filter((entry) => entry && entry.id).map((entry) => ({
          title: String(entry.title || "Video YouTube"),
          url: `https://www.youtube.com/watch?v=${entry.id}`,
          videoId: entry.id,
          ago: "",
          duration: formatDuration(entry.duration),
          author: String(entry.channel || entry.uploader || ""),
          thumbnail: `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`,
        })));
      } catch (parseError) {
        reject(parseError);
      }
    });
  });
}

// Returns at most `limit` unique videos: yt-search's, newest uploads first, then (past ~20,
// when `ytDlpPath` exists) more from yt-dlp in YouTube's relevance order.
async function searchYouTube(query, limit, ytDlpPath = "") {
  const useYtDlp = limit > 20 && ytDlpPath && fs.existsSync(ytDlpPath);
  const [result, extra] = await Promise.all([yts(query), useYtDlp ? searchWithYtDlp(query, limit, ytDlpPath).catch(() => []) : []]);
  const seen = new Set();
  const first = (result.videos || [])
    .filter((video) => video.url && video.videoId && !seen.has(video.videoId) && seen.add(video.videoId))
    .map((video, index) => ({ video, index, age: videoAgeMs(video.ago) }))
    .sort((a, b) => a.age - b.age || a.index - b.index)
    .map(({ video }) => ({
      title: String(video.title || "Video YouTube"),
      url: video.url,
      ago: String(video.ago || ""),
      duration: String(video.timestamp || ""),
      author: String(video.author?.name || ""),
      thumbnail: /^https:\/\/i\.ytimg\.com\//.test(video.thumbnail || "") ? video.thumbnail : "",
    }));
  const more = extra.filter((video) => !seen.has(video.videoId) && seen.add(video.videoId)).map(({ videoId, ...video }) => video);
  return [...first, ...more].slice(0, limit);
}

// Creates (if needed) and returns `root\<keyword>`, a folder name Windows accepts.
function createSearchOutputFolder(root, query) {
  let folderName = String(query)
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ")
    .replace(/[\s-]+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .trim()
    .slice(0, 80)
    .replace(/[._]+$/g, "") || "ket_qua_tim_kiem";
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(folderName)) {
    folderName = `_${folderName}`;
  }
  const rootDirectory = path.resolve(root);
  const outputDirectory = path.resolve(rootDirectory, folderName);
  if (!outputDirectory.startsWith(`${rootDirectory}${path.sep}`)) {
    throw new Error("Tên thư mục từ khóa không hợp lệ.");
  }
  fs.mkdirSync(outputDirectory, { recursive: true });
  return outputDirectory;
}

module.exports = { searchYouTube, videoAgeMs, formatDuration, createSearchOutputFolder };
