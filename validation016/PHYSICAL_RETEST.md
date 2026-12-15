# Behaviour Record 0.16 • physical camera retest

14 December 2026. The active protocol covers Behaviour Record only. Historical plans are archived. Local source, Edge headless, Web Camera (5843:d529), silent recording, 30 fps requested, ten seconds per clip, no external clock. We used the mode control through the capture API. The harness observed the start button disabled at 1.5 s in all four attempts. Normal graphics settings and five-second warmup were retained. The recording canvas now follows video callbacks without a second sampling timer.

| Run | Height | Seconds | Frames | Average fps | Intervals >50 ms | Maximum ms |
|---|---:|---:|---:|---:|---:|---:|
| jplBF6 | 720 | 10.158 | 306 | 30.12 | 1 | 55.2 |
| jplBF6 | 1080 | 10.156 | 301 | 29.67 | 2 | 256.4 |
| ezghcv | 720 | 10.192 | 307 | 30.12 | 1 | 51.8 |
| ezghcv | 1080 | 10.163 | 302 | 29.70 | 3 | 217.5 |

All four SHA-256 digests and gap counts agreed with the independent audit. No nonpositive frame timestamp intervals were found. All four independent audits flagged non-monotonic DTS at the FFmpeg null output. The application decoded all four using the demuxer time base. Separate strict decoding of the final two files returned zero with final downsampled mean luma of 118.1 and 119.8. Timing gaps remain, especially at 1080p. The measurements do not establish dropped sensor frames or calibrated time accuracy.

The first phone fallback test timed out when stabilization delayed device registration. We separated registration from readiness and verified fallback and simulated phone operation. Synthetic monitor checks covered startup, darkness, unchanged samples and recovery. The Windows executable was rebuilt. Physical tests ran from source.
