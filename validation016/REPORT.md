# Behaviour Record 0.16 • local verification

Application and tests at add588b2ffcecbc5bf8b205914bc6b113eb13c2e, branch development/0.16. Reference release d70df90f463fc4925be1059550b487dd43344d56 remains archived with its independent evidence in validation/. Windows 10, Python 3.13, Node 24, FFmpeg 9.1, R 4.4.2. Windows portable ZIP SHA-256 96cb600108ffb12eb87cbe10fe20a28aab026f9aedce9cac867969c193e29bf0. ZIP CRC checked. Automated tests exercised source. The executable still requires clean-machine testing.

## Design and observed outcomes

We repeated the five synthetic scenarios with seed 20261214 in a separate directory. The expected paths use work/sim016. All 540 ordered trial rows and the 15 plan round trips matched. The 545 uploads, including five retakes, matched expected keys, filenames and SHA-256 values. The adapter also checked per-file JSON against session metadata, decoded frame count, original and output digests and retake linkage. All 16,910 selected populated workbook cells matched. See tables and derived/takes.csv. Refer to the baseline report for scoring definitions.

The duplicate CSV and invalid auto MP4 cases that failed in 0.15 were rejected. A separate test covered all three import formats, forced a state-write failure after conversion, verified rollback of all three files, and retried the same job. Premature TCP EOF returned HTTP 400, followed by a successful byte-identical retry. These are isolated local faults. Power loss and device roaming remain untested.

Six conversions decoded successfully. The independent audit returned 1 as expected for invalid and absent controls. Only synthetic conversions entered the nominal timing analysis. See final/statistics.log. All three exchange file structures passed. BORIS 10.0.2 read 20 observations and 100 variables, verified project integrity and played 20 files with its bundled headless engine. See final/reader.log, boris.log and playback.log. Commercial imports, GUI coding, physical cameras, Linux, macOS, smartphones, biological outcomes and human usability remain untested in this run.

## Regression history and reproducibility

The development run (suite.csv and logs/) spanned edits. Early failures included a plain-text upload fixture, directory assertions predating sidecars and browser timeouts. Some valid browser MP4s emitted non-monotonic output timestamps when FFmpeg rounded to its default null-output time base. Preserving demuxer time base allowed all 12 available browser MP4 samples to decode. The final run uses real synthetic payloads for successful transfers, separate invalid input controls, and explicit checks for sidecars and retained uploads. See final/results.csv for individual exit codes and UTC timestamps. Exit code zero indicates success.

Use the baseline reproduction instructions with validation016 as the script and output directory, a fresh work/sim016 and a new audit directory. Run regression.py in addition to disconnect.py. Run tests/verify-analysis-export.py with --boris-python for the optional BORIS check. Path prefixes were normalized after testing. Recreate temporary videos before reopening a distributed BORIS project. Source uploads that underwent conversion are retained as .source files. They may contain material outside the final crop and increase storage requirements. SHA-256 detects byte changes against a trusted digest. JSON and local history are editable. Verification decodes video and does not certify sensor timing, audio quality or frame continuity.

Final suite: 12/12 scripts exited successfully. Both v0.15 risk cases passed the new rejection criteria.
