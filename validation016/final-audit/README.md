# Behaviour Record 0.16 | Closing audit, 15 December 2026

Application revision b73c471. The original study on 4a5761f remains separate. Working-tree SHA-256 values in inventory.csv cover 79 files, including application code, configuration, user-facing resources, tests and six follow-up tools. Python compilation covered 25 files and Node syntax checks covered 19. The other 35 are inventory entries. The historical datasets were excluded. This is an internal engineering review, not an independent security or scientific certification.

## Findings and disposition

- The same five-field key now applies to imported and directly submitted plans after whitespace trimming. Comparison remains case sensitive and preserves leading zeros. Repeated takes remain separate from plan admission. Legacy sessions load unchanged. Export the session before resolving duplicate legacy keys in a new plan. No historical record is merged automatically.
- The session is flushed to a new exclusive file and synced before replacement. In-memory state changes only after replacement. Fault injection at sync and replacement preserved the prior session. The tests also verify that moving a recording does not allow a new take to reuse its sidecar or retained source name.
- Browser tests now inspect video timestamps and wait for simulated camera readiness. A separate five-case test covers long and short MP4 and streaming WebM and an invalid file.
- Desktop preview rate cannot certify recorded timing. Short-event interpretation requires checking saved timestamps. No additional physical validation was conducted during this review.
- Export checks passed on the tested records. Native reading and playback were verified for BORIS 10.0.2. ANY-maze and EthoVision XT were checked at file level. Exported paths, reviewer notes and retained uploads can disclose sensitive material. Review them before sharing. Local digests are editable and reviewer names are not authenticated.
- The tests ran from Windows source. Linux, macOS, hardware transport, deployment binaries, external tunnel availability, translations and actual power interruption are outside this sign-off.

## Recovery after an interruption

Close the application, back up the session and recordings, then run the following from the repository root for each recording directory using Python 3.11 or newer.

    python validation016/reconcile.py "path/to/sessao.json" "path/to/videos"

The tool reads files only. Exit 0 indicates no findings, exit 1 indicates findings or an execution error. Compare the output with the original plan, archived sessions and trusted hashes. A file outside the current session can be a valid prior take. A missing sidecar may be a legacy file. Never discard or relink recordings solely on these flags. Power loss can still leave an unreferenced video between media publication and session replacement. No automatic reassignment is attempted.

Additional checks from the repository root

    node tests/helpers/regression.cjs
    python validation016/test_reconcile.py
    python tests/verify-session.py

Reconciliation was checked against an existing recording and disposable fixtures with changed bytes, moved media, an unrelated session, a partial upload and a detached retained source. The test confirmed that the fixture files stayed unchanged.

All 14 top-level test scripts passed in one sequential run on Windows. See suite.csv for UTC start, end and exit status. All five additional media cases and the standalone reconciliation checks passed. The original 540-row study was not repeated on this maintenance revision.
