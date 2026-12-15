const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const check = require("./check-recording.cjs");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "br-media-"));
try {
  for (const seconds of [0.5, 2]) {
    for (const ext of ["mp4", "webm"]) {
      const file = path.join(dir, seconds + "." + ext);
      const args = ["-v", "error", "-f", "lavfi", "-i", "color=size=64x64:rate=30", "-t", String(seconds)];
      if (ext === "webm") {
        fs.writeFileSync(file, execFileSync("ffmpeg", [...args, "-c:v", "libvpx", "-live", "1", "-f", "webm", "pipe:1"]));
        const metadata = execFileSync("ffprobe", ["-v","error","-show_entries","format=duration","-of","json",file]);
        assert.equal(JSON.parse(metadata).format.duration, undefined);
      } else {
        execFileSync("ffmpeg", [...args, "-c:v", "mpeg4", file]);
      }
      if (seconds < 1) assert.throws(() => check(file), /decoded video span/);
      else check(file);
    }
  }
  const invalid = path.join(dir, "invalid.webm");
  fs.writeFileSync(invalid, "broken");
  assert.throws(() => check(invalid), /ffprobe/);
  console.log("Passed 5 media regression cases.");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
