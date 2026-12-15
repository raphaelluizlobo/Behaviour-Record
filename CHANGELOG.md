# Changelog

## 0.16 — unreleased

- Flush the session before replacement and avoid reusing a name associated with retained source or metadata files.
- Add a read-only recording reconciliation tool and [audit notes](validation016/final-audit/README.md).
- Check decoded frame spans in WebM regression tests and wait for simulated phone camera readiness after reconfiguration.

- Add explicit 720p30, warmup, image checks and measured preview rate. Include per-take timestamp diagnostics.
- Request frames after drawing and bypass neutral filters. Prefer VP8 on desktop at 1080p and above to reduce startup stalls. Preserve explicit output choices.
- Audit decoded video at the demuxer time base. Retain strict error checks and count intervals strictly above 1.5 target periods with nanosecond rounding tolerance.

- Reject duplicate trial keys in imported and directly submitted plans and verify decoded video before saving.
- Record SHA-256 digests, camera context, timestamps, media properties and take relationships in adjacent JSON files. Retain uploads when converting.
- Export a desktop JSON manifest with the plan, recording history and active study. Recording requires FFmpeg and ffprobe.
- Add regression coverage for real media transfers, metadata and original preservation. See validation016 for synthetic verification.

## 0.15

Feature inventory for the 0.15 snapshot. Earlier versions introduced some of these features.

- Record from a computer camera, or pair a phone using a QR code for camera input or remote control.
- Plan trials by animal, stage and day. Keep earlier takes and associate the selected recording with its trial.
- Adjust framing and effects, and choose a video output format.
- Use Simple mode for acquisition or ARRIVE 2.0 mode to document study design, criteria, occurrences and outcome decisions.
- Export trial tables and prepare schedules or observation files for ANY-maze, EthoVision XT and BORIS.
- Launch from the Windows executable or run from source on Linux or macOS. The macOS launcher uses Application Support for study data and the native folder picker for recordings.
