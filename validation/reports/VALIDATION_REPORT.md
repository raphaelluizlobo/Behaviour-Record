# Behaviour Record v0.15 — technical validation

14 December 2026, São Paulo. Source d70df90f463fc4925be1059550b487dd43344d56. [Published software](https://doi.org/10.5281/zenodo.25207609). Local branch `scientific-validation`. The release archive served as a hash reference. Execution used source on Windows 10 x64 build 19045, Ryzen 7 5700X, approximately 32 GiB RAM, Edge 159, Python 3.13.13, Node 24.11.1, FFmpeg/ffprobe 9.1 and R 4.4.2. See logs for versions and UTC times. Storage model unavailable through system management queries.

## Findings

The tested workflow maintained identity across five predefined plans and five extra takes. Two fault injections exposed gaps in duplicate detection and media acceptance. These results support a software verification section for a methods paper. Physical capture reliability, comparative performance, usability and biological validity remain open.

| Endpoint | Observation | Evidence |
|---|---|---|
| Existing scripts | 10/12 passed initially. Theme and catalog failed writing screenshots to a missing directory. Both passed after creating work/behaviour-build. An additional export run with BORIS passed. | AUTOMATED_TEST_RESULTS.csv and logs |
| Plan integrity | All five plans matched in order. All 15 CSV, tab-delimited TXT and XLSX plan round trips preserved the five design fields. | PLAN_RESULTS.csv |
| Take integrity | 540 planned rows plus 5 retakes. All 545 IDs, path assignments and SHA-256 comparisons matched, including five originals rechecked after replacement. | derived/takes.csv |
| Encoded media | 6/6 converted files decoded at 160 × 90, 30 fps, 30 frames. Nominal signed bias and median absolute error were 0 s. Maximum interval 34 ms. Zero gaps above 50 ms. Both negative controls returned error as intended. | VIDEO_VALIDATION_RESULTS.csv and raw/audit |
| Documentation | 16,910/16,910 selected nonempty reference cells matched. The wider set of checks including dimensions, ordering and review history passed 18,025/18,025. | ARRIVE_VALIDATION_RESULTS.csv |
| Exchange | Three OF profiles matched 20 rows each. BORIS 10.0.2 opened the project, returned 100 expected variable values and 20 media paths, and passed CLI integrity. Bundled libmpv advanced through all 20 clips with null output. | INTEROPERABILITY_RESULTS.csv |
| Recovery | Session reload succeeded for five scenarios. A premature loopback TCP end returned HTTP 400 and left no partial file. Retrying the same job returned 200 and identical bytes. | STABILITY_TEST_RESULTS.csv and disconnect.log |

The invalid control consisted of seven bytes. The independent audit exited 1 because it retained both negative controls. Separately, a complete upload labeled video/mp4 containing seven garbage bytes was accepted in automatic mode. BORIS export rejected missing and corrupt media with mediaReadError. A repeated identical five-field CSV row was accepted. The JS editor rejected repeated animal IDs in every plan. A repeated animal across different stages is valid. The duplicate-import check is an exploratory risk criterion, not a documented product requirement.

## ARRIVE 2.0 documentation

[Official checklist](https://arriveguidelines.org/arrive-guidelines). The workbook provides notes for items 1–21. Item 1 has structured group and unit assignments, item 2 has distinct included unit counts by group and outcome, item 3 has criteria notes and dated review decisions, and item 6 has named outcomes. Items 8 and 9 have partial context from labels, stages, days and trial numbers. Randomization and blinding (4–5), analysis (7), results (10) and recommended information (11–21) depend on author input. Counts do not establish sample-size justification. The application cannot determine whether a procedure occurred or whether criteria were scientifically appropriate.

| Fixture | Rows | Matched / applicable cells | History rows |
|---|---:|---:|---:|
| Open Field | 20 | 654 / 654 | 64 |
| Elevated Plus Maze | 20 | 654 / 654 | 64 |
| Novel Object Recognition | 40 | 1,274 / 1,274 | 104 |
| Morris Water Maze | 400 | 12,434 / 12,434 | 824 |
| Fear Conditioning | 60 | 1,894 / 1,894 | 144 |

The denominator includes 10 trial cells per row, eight populated review cells per outcome plus two reasons per plan, five cells per take, 20 sample summary cells, three protocol notes and four bookmark values. A separate check covers each review history record, four sheet lengths, UTC offset, timestamp ordering and history length. The expected total is 24 setup edits plus two decisions per row. A bookmark appears in Moments. The first adapter incorrectly counted it as an extra history edit and assigned groups using only the first 20 rows, which covered five MWM IDs. This interrupted the first run during sorting. We corrected both adapter assumptions, reran in clean directories and separated cell counts from consistency checks. These exploratory changes limit confirmatory interpretation. No product code changed.

## Interpretation and evidence boundaries

One input clip underlies all six conversions. Stream duration was available for four containers. WebM and MKV used timestamp-span estimates. No timestamp pattern establishes sensor frame loss. The 545 media payloads differ by a synthetic MP4 free box. Their hashes distinguish byte streams, not scenes. The independent reference was frozen before application comparison. Workbook and study timestamps were generated at execution. See [Methods](../manuscript/MANUSCRIPT_METHODS_DRAFT.md), [limitations](LIMITATIONS.md) and [prospective work](NEXT_STEPS.md).

Competitor features in the [matrix](../tables/COMPETITOR_COMPARISON.csv) are documented examples as of the review date. Unspecified versions indicate documentation without an identified release. No performance rank follows from these descriptions. BORIS reader testing is a separate interoperability observation.

## Reproduction

Use a disposable checkout at the stated hash with the validation scripts, protocol and fixtures. Keep the archived outputs separately. Use the dependencies in logs/environment.txt and put ffmpeg and ffprobe on PATH. Run from repository root. Create work/behaviour-build. Run every tests/*.py with Python and every tests/*.cjs with Node sequentially. Capture stdout, stderr, commit, UTC start/end and exit code for each invocation. For optional BORIS validation repeat verify-analysis-export.py with --boris-python pointing to portable python.exe.

1. Run `python validation/scripts/reference.py` and compare the reference hash to the archived digest. Run `node validation/scripts/plan.cjs`.
2. Run `python validation/scripts/videos.py` with a fresh raw/audit destination. Inspect both controls. Run `python validation/scripts/check.py` with a fresh work/sim and `python validation/scripts/disconnect.py` in a separate process.
3. Prepend portable BORIS Lib/site-packages/boris/misc to PATH. With its Python run `-m boris.boris_cli -p <absolute path to the regenerated .boris> -c check_project_integrity`, `validation/scripts/reader.py` and `validation/scripts/playback.py`. Save the three outputs as boris.log, reader.log and playback.log. Store disconnect.log and the suite logs using the supplied filenames. Use fresh logs throughout.
4. Copy raw/audit/video_audit.csv to tables/VIDEO_VALIDATION_RESULTS.csv under validation. Run `Rscript validation/scripts/STATISTICAL_ANALYSIS.R`. Review outcomes before archiving. The packaging helper is specific to this run's successful log markers and directory layout. It normalizes checkout prefixes in logs, probe errors and the BORIS project after testing. Rebuild work/sim to restore media references. ZIP omits the temporary work tree. Validate SHA256SUMS relative to validation/. Hashes apply to the distributed copies.
