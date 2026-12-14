const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { filterLinks } = require("../lib/link-filter");
const { formatDuration } = require("../lib/youtube-search");

test("filterLinks drops repeated ids and videos already in the folder", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "filter-"));
  fs.mkdirSync(path.join(dir, "keyword"));
  fs.writeFileSync(path.join(dir, "keyword", "Old Song [AAAAAAAAAAA].mp3"), "");
  fs.writeFileSync(path.join(dir, "Lạc Trôi： Official MV [ZZZZZZZZZZZ].mp3"), "");
  fs.writeFileSync(path.join(dir, "Video Only [CCCCCCCCCCC].mp4"), ""); // other mode: ignored
  const titles = { BBBBBBBBBBB: "Lạc Trôi: Official MV", CCCCCCCCCCC: "Video Only", DDDDDDDDDDD: "New Song" };
  const contents = [
    "https://www.youtube.com/watch?v=AAAAAAAAAAA",
    "https://youtu.be/BBBBBBBBBBB",
    "https://www.youtube.com/watch?v=CCCCCCCCCCC",
    "https://www.youtube.com/shorts/CCCCCCCCCCC",
    "https://www.youtube.com/watch?v=DDDDDDDDDDD&t=10",
    "https://www.youtube.com/watch?v=EEEEEEEEEEE",
  ].join("\n");
  const result = await filterLinks({
    contents,
    directories: [dir, path.join(dir, "missing")],
    mode: "audio",
    getTitle: async (id) => { if (id === "EEEEEEEEEEE") throw new Error("offline"); return titles[id]; },
  });
  assert.equal(result.duplicates, 1);
  assert.equal(result.existing, 2);
  assert.deepEqual(result.contents.split("\n"), [
    "https://www.youtube.com/watch?v=CCCCCCCCCCC",
    "https://www.youtube.com/watch?v=DDDDDDDDDDD&t=10",
    "https://www.youtube.com/watch?v=EEEEEEEEEEE",
  ]);
});

test("formatDuration", () => {
  assert.equal(formatDuration(173), "2:53");
  assert.equal(formatDuration(3725), "1:02:05");
  assert.equal(formatDuration(undefined), "");
});
