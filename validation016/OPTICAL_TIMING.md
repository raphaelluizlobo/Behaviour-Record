# Independent optical timing protocol (pending)

Use a separate battery-powered stopwatch or a second device showing elapsed time to 0.01 s. Disable notifications. Keep the display and moving inanimate target readable throughout. A host timer, the recording UI and video metadata alone cannot supply an independent optical reference.

1. Verify legibility in a short pilot. Keep device, camera, exposure, illumination and configuration fixed and document the clock model and display refresh where known.
2. Repeat three recordings per condition at 720p and 1080p, 30 fps, for 60 and 300 s, in balanced order. Preserve original files and hashes. Record interruptions and illegible displays.
3. In presentation order, read the first and last unambiguous complete displays and intermediate readings near each 10 s boundary. Use zero-based decoded frame indices. Have a second reader check the entries independently. Document disagreements and omitted readings.
4. Create one CSV per video with columns frame_zero_based,stopwatch_seconds. Convert minutes to total seconds. Run python validation016/optical_clock.py VIDEO CSV with ffprobe on PATH.
5. Report the final signed discrepancy per recording and its absolute value. Inspect intermediate deviations for drift and discontinuities. Summarize by recording, keeping repeated readings nested. Do not infer sensor latency, exact frame loss or sub-refresh accuracy. Include uncertainty from display refresh, stopwatch precision, exposure and rolling shutter.

A synthetic 25 fps fixture with frame indices 2 and 27 and fabricated readings of 15.00 and 16.01 s returned -10 ms as expected. This checks arithmetic only. No independent optical measurements were made in this fixture.
