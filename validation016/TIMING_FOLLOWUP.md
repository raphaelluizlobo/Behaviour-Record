# Behaviour Record 0.16 | Timing follow-up, 15 December 2026

The original 18 recordings and original exit codes remain unchanged. In the three 300 s runs per configuration, 1080p VP8 showed 369 intervals over 100 ms versus one for 720p H.264. The slowest 30 s window at 1080p ran at 20.44 fps (block 2, 90 to 120 s). The largest gap began at 270.683 s and lasted 640 ms. Preview readings in that block were 29.3 to 30.3 fps. Rates are interval counts divided by elapsed presentation time. Windows assign intervals by start time and include any overrun in the final window. See windows.csv, calculated with windows.py from the original study checkout.

## Post hoc physical investigation

Four new 60 s trials on the same Windows workstation and Web Camera, inanimate target, 1920 x 1080, nominal 30 fps, no audio, headless Edge, canvas requestFrame, 6 Mbps requested. The harness recorded request times and restricted MIME support to MP4 for the H.264 trials only. Application code was unchanged. Recordings were sequential, with no other BR test running during capture. The two clocks on this host are not independent external references.

| Order | Encoder | Encoded fps | Largest interval (ms) | First request interval (ms) |
|---|---|---:|---:|---:|
|1|VP8|30.029|58.0|30.4|
|2|H.264|29.977|225.5|226.4|
|3|H.264|29.969|194.8|194.8|
|4|VP8|30.029|55.0|30.0|

Both H.264 maxima occurred between the second and third encoded frames. A delay was already visible between the first two canvas requests. Request counts and output counts can differ. The earlier prolonged VP8 instability did not recur in these shorter runs. Load, camera delivery, rendering and encoder effects cannot be separated conclusively. Retain the current default. Check saved frame timestamps before short-event analysis. Repeat longer trials with host load and source-frame telemetry before drawing causal conclusions.

The accompanying encoders.csv includes SHA-256 identifiers. JSON files retain request and presentation timestamps. The harness ab.cjs takes seconds, height and a fresh run directory name under work. It activates a real camera. Only run with a private inanimate target. analyze.py requires ffprobe and the four run directories.

## Automated tests

After test commit 5126744, 12/13 passed in the full run (tests.csv). All three WebM scripts passed. Five additional media cases passed via node tests/helpers/regression.cjs. The phone simulation timed out at recording start twice including an isolated repeat. After waiting for mobile camera readiness following capture reconfiguration, two consecutive isolated repeats passed (final-phone.txt). Across runs all 13 passed, without a second full-suite run. This does not establish physical phone performance.

## Independent clock

Pending. No stopwatch was present. See OPTICAL_TIMING.md. No external accuracy estimate is available.
