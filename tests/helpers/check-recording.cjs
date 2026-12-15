const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

// MediaRecorder may finish a streaming WebM without writing Segment.Duration.
// Check decoded video frames, so audio or a misleading header cannot hide a short clip.
module.exports = function checkRecording(file) {
  const { frames, format } = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_frames",
    "-show_entries", "frame=best_effort_timestamp_time:format=duration",
    "-of", "json", file
  ], { encoding: "utf8" }));
  assert.ok(frames?.length >= 2, file + ": insufficient video frames");
  const pts = frames.map(frame => parseFloat(frame.best_effort_timestamp_time));
  assert.ok(pts.every((t, i) => Number.isFinite(t) && (!i || t >= pts[i - 1])),
    file + ": invalid presentation timestamps");
  const span = pts.at(-1) - pts[0];
  assert.ok(span > 1, file + ": decoded video span " + span);
  if (format?.duration != null && format.duration !== "N/A") {
    assert.ok(Number(format.duration) > 1, file + ": duration " + format.duration);
  }
};
