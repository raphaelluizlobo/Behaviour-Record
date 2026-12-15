# Behaviour Record 0.16 — extended physical pilot

Single Windows workstation, Edge headless, Web Camera (5843:d529), 30 fps requested, silent, local source. Durations were scheduled by an external Node harness with 30 s state checks. The browser reported both requested dimensions. No independently calibrated timing signal. All six main recordings passed strict FFmpeg decoding, independent SHA-256 comparisons and per-file gap counts. Each timestamp series had zero missing and zero nonpositive intervals. See LONG_CAPTURE.csv for exact measurements.

| Container | Mode | Target (s) | Encoded span (s) | Frames | Intervals over 50 ms | Maximum (ms) |
|---|---|---:|---:|---:|---:|---:|
| MP4/H.264 | 720p | 60 | 60.150 | 1799 | 8 | 54.2 |
| MP4/H.264 | 720p | 300 | 300.293 | 8978 | 58 | 56.7 |
| MP4/H.264 | 1080p | 60 | 60.190 | 1796 | 14 | 193.2 |
| MP4/H.264 | 1080p | 300 | 300.240 | 8972 | 62 | 189.3 |
| WebM/VP8 | 1080p | 60 | 60.141 | 1799 | 12 | 67 |
| WebM/VP8 | 1080p | 300 | 300.249 | 8974 | 99 | 74 |

MP4 duration uses stream metadata. WebM uses the timestamp span plus an estimated final interval. Observed fps uses the number of intervals divided by first-to-last timestamp span. Counts above 50 ms describe encoded timing, not confirmed camera losses. Nominal errors include harness and recorder timing.

The largest H.264 intervals began at 21.5 ms and 0 ms in the 1080p runs. An exploratory 700 ms encoder warmup still produced a 215.1 ms maximum in a short run. A short VP8 diagnostic yielded 51 ms. An intermediate 60 s trial still chose MP4 because the silent MIME list placed generic MP4 second (maximum 222.4 ms). We corrected selection by codec and confirmed VP8 at runtime. Desktop frames at least 1080 pixels high now prefer VP8 when available. Explicit format conversion remains available. VP8 reduced the worst observed stalls, but the 300 s gap count increased. One run per condition, fixed order and different time bases preclude claims of superiority or a universally stable cadence.

The independent audit now preserves the demuxer time base in the FFmpeg null output. Four earlier clips previously flagged for output DTS rounding passed reanalysis. Strict decoding and stderr checks remain enabled. A nanosecond tolerance avoids floating point misclassification at the threshold. Original timestamps were retained without resampling.

Post-run regression exposed a suspended frame callback in a hidden camera tab. The final build adds a hidden-tab fallback, tested with simulated cameras. The camera-health, bidirectional control and phone fallback tests passed. Physical captures used foreground source builds before this hidden-tab fix. The packaged executable requires separate testing. The local test harness scripts are run from the source root with the pilot directory at ../../pilot016. Re-auditing archived files requires a fresh output directory.
