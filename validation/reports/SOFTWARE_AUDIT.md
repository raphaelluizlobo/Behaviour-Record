# Source audit before testing

Target v0.15 at d70df90f463fc4925be1059550b487dd43344d56. Programmatic review covered every tracked text file, Python ASTs and JS syntax. Manual review targeted data and recording paths. See logs/inventory.txt for hashes and symbols and logs/environment.txt for dependencies.

desktop.py opens Edge on Windows. macos_desktop.py shares the Linux browser launcher. server.py runs a threaded service with one active plan, selected row and job under a lock. change_state replaces sessao.json via a temporary file. app.js creates rows in stage, animal and trial order, draws overlays and accumulates MediaRecorder chunks. capture.js and framing.js handle filters, preview and cropping. Native phone uploads use a separate conversion path. catalog.js, translations.js, strings.txt and tutorial.js supply presets and localized help. Runtime dependencies include openpyxl, cryptography, a browser, optional cloudflared and external FFmpeg tools.

| Feature | Status | Evidence and limit |
|---|---|---|
| Plan | Implemented | createPlan rejects duplicate labels. clean_rows accepts repeated keys and checks five fields and the 10,000-row limit. |
| Technical metadata | Partial | save_video records path and elapsed duration. probe_media reads FPS, duration and audio on demand for BORIS. |
| IDs | Implemented | Random 64-bit job/take and 96-bit study IDs. No global uniqueness registry. |
| Integrity | Partial | publish_take avoids overwrite. Offset retries support transfers. Auto can bypass decoding. |
| Video SHA-256 | Absent | Preview cache hashes path, size and modification time. HMAC protects media URLs. Neither hashes video contents. |
| General JSON export | Absent | Internal JSON state and study archives, dedicated BORIS JSON project. User tables are CSV, TXT or XLSX. |
| Release in recording | Absent | Study version counts edits. Software version is documented separately. |
| Camera settings | Partial | Device and mode in heartbeats, capture settings per job, no persistent per-take device snapshot. |
| Originals | Partial | Auto may preserve bytes. Conversion deletes staging files. Overlays and crop may precede encoding. |
| Retakes | Implemented | preserve_take retains paths, study.takes maps IDs to rows. Filename suffixes resolve collisions. |
| Traceability | Partial | arrive_study.patch checks previous values. UTC edits, marks and reviews are exported. Local files remain editable and reviewer names are free text. |
| Remote security | Partial | internet_link.py uses separate bearer credentials in QR fragments and HTTPS Quick Tunnels to a local listener. Cloudflare mediates traffic. Legacy PAN, USB and remote helpers are separate. |
| Data protection | Partial | Local storage and authorization checks. Reports reveal paths. No application encryption at rest or immutable log. |
| Field performance | Unvalidated | Real cameras, network reliability, usability and biology require independent observation. |

Eight browser/JS scripts cover simulated capture, UI, fallback, localization and retakes. Four Python scripts cover reports, listener isolation, exports and conversion. Additional targets include independently specified plans and field counts, byte preservation, malformed uploads, restart and native reader checks.
