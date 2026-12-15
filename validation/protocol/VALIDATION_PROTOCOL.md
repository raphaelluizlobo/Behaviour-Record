# Behaviour Record — Scientific validation protocol

Draft 0.1 | 14 December 2026 | Prepared for prospective review, not a registered protocol

Software under study: Behaviour Record v0.15 (https://doi.org/10.5281/zenodo.25207609). Repository: https://github.com/raphaelluizlobo/Behaviour-Record. Freeze the exact tag, commit, dependency versions, binary hash and configuration before tests. Use a separate working copy and separate synthetic data directory. This protocol contains planned tests, not experimental results.

## Objective and hypotheses

Assess whether the software reliably creates usable video records and preserves the association between a recording and its experimental context; compare data organization and operator effort against realistic alternative workflows; assess structured documentation and export compatibility. Do not claim biological validity, animal tracking accuracy, ARRIVE compliance, or improved reproducibility of biological results solely from these tests.

## Design and comparators

Stage A: automated conformance tests of the frozen release. Run the existing test suite, inspect actual module interfaces, add external tests where needed, retain raw logs. Stage B: hardware benchmark on Windows with Behaviour Record, OBS Studio plus a predefined spreadsheet/naming workflow, and MultiCam Recorder if its current release supports the matched task. Record exact comparator versions and configuration. Use the same camera, lighting, resolution, requested FPS, recording durations, storage device, computer, codec/quality where feasible. Record unmatched settings rather than silently forcing equivalence. Do not interpret a one-camera study as a multicamera comparison. Stage C: verify Linux and macOS on actual hardware; virtual cameras or headless tests are separate evidence. Stage D: independent operator workflow study, subject to prior ethics assessment; optional if unavailable, in which case restrict claims to automated task counts and single-operator descriptive timings.

## Pilot and confirmatory recording benchmark

Pilot: 3 durations (10, 60, 300 s), 2 requested modes (720p/30 FPS and 1080p/30 FPS), 3 repeats per configuration, per arm = 18 recordings per arm (54 with 3 arms). Randomize tool order within each matched block using fixed seed 20261214; balance order where possible; note camera constraints. Use physical camera viewing a moving object and independently generated, visible timing signal (e.g., LED with logged transition times, or validated display-based timecode with refresh limitations recorded). Prefer independent calibration of timing signal. Use the same start/stop rule; log user initiation separately from encoded duration. Control exposure, lighting, audio, load and sleep settings. Log actual device properties and software versions. A virtual camera is a useful additional test, not a substitute for the physical experiment.

Confirmatory design: after the pilot and before collecting new data, freeze meaningful accuracy margins and sample size using observed variability and the planned estimand. A starting proposal is 60 independent scheduled captures per arm with balanced duration/mode blocks, across multiple sessions; increase if precision or clustering requires. Zero failures among 60 independent captures yields a one-sided 95% exact upper bound of about 4.87% for failure probability, not evidence of zero failure risk. Dependence between captures can invalidate this binomial interpretation. Separate exploratory pilot results from confirmatory claims.

## Endpoints and provisional acceptance criteria

| Domain | Metric | Pilot engineering target (not an established field standard) |
|---|---|---|
| Acquisition integrity (primary) | Decodable intended videos / scheduled captures; missing files count as failure | All planned files decode; any failure investigated and retained in results |
| Identity integrity (primary) | Correct animal/stage/day/trial/take association / scheduled records | No wrong associations, silent overwrites or missing records in defined tests |
| Duration | Signed and absolute error versus independently measured actual interval; report nominal-target error separately | For 60 s and 300 s captures, initial target <= max(0.25 s, 1% of reference duration); recalibrate for use case before confirmatory test |
| Frame timing | Median, p95, max inter-frame timestamps; nonpositive intervals; gaps >1.5 nominal period | Report distributions; gaps are flags, not confirmed dropped frames; no universal threshold asserted |
| Resolution | Actual width/height vs requested or explicitly documented fallback | All deviations reported; no silent unexpected resolution change |
| Preservation | Hash of prior file before/after re-recording, recovery or export | Prior hash unchanged where preservation is required |
| Export | Expected records vs imported records; mapping correctness | All supported fields and expected records preserved for defined workflow; report manual steps |
| ARRIVE documentation | Correct completed applicable fields / independently defined applicable fields | All prespecified scenario facts correctly retained; not a measure of full ARRIVE compliance |
| Efficiency | Active operator seconds, elapsed seconds, manual actions, correction count | Estimate paired differences and uncertainty; no superiority threshold until prespecified |

The accompanying audit script performs independent encoded-video inspection, not physical timing calibration. It records stream/container duration, frame timestamps, checksums, decoded frames and decode errors. Nominal target duration must not be confused with actual measured duration. FFmpeg timestamps can be variable or rewritten by encoders; measuring true dropped frames requires an external frame-index/timecode reference or hardware telemetry. Hash equality between copies is not necessarily a duplicate recording error. Preserve original files.

## Synthetic study scenarios and ground truth

Create immutable JSON/CSV ground truth independent of application output; seed 20261214. Use at least five plans: Open Field (20 animals x 1 day x 1 trial = 20); Elevated Plus Maze (20 x 1 x 1 = 20); Novel Object Recognition (20 x 2 stages x 1 = 40); Morris Water Maze (20 x 5 days x 4 trials = 400); Fear Conditioning (20 x 3 stages x 1 = 60). These are workflow fixtures, not claims about standard biological protocols. Include repeated trial numbers across different stages, exceptional identifiers, shared experimental units, re-recorded takes and one deliberate missing or excluded outcome per selected plan. Preserve expected outcomes and reasons separately. Do not treat the 540 rows as 540 independent subjects. Test supported locale and file-format variations, including safe Unicode paths. Use dummy media for large workflow tests; hardware capture results are separate.

Record expected and observed identifiers, planned and actual paths, current take, original checksum, recording state, outcome decision, reason, reviewer, date and export field mapping. Exact-match comparison must be independent from the code generating export. Inspect the application's actual schemas and adapt test adapters accordingly; avoid assuming internal endpoints or filenames.

## Failure and recovery scenarios

Exercise duplicate names, re-recording, previous-trial navigation, invalid import, unsupported file, interrupted save, disconnected phone, retry upload, destination changed, and app restart. Only test supported operations and failure modes; record explicit unsupported or not-tested statuses. Use disposable copies and synthetic data. For a network interruption, use an isolated test link, never production data. Verify that previously completed files and their metadata survive; record whether the interrupted take is recovered, safely flagged, or lost. Test privacy with local dummy video, inspect network behavior and document Cloudflare transport and limitations; never expose real animal or participant records to a public tunnel.

## Interoperability

For each of ANY-maze, EthoVision XT and BORIS, distinguish file schema validation, actual import on a named installed version, and downstream video playback/analysis. Use a fixed set of cases (e.g., 20 trials including a repeat and one exclusion where supported). Follow documented steps and report manual mappings. Do not imply automatic video assignment where it is manual. If a license or device is unavailable, record NOT_RUN rather than PASS. BORIS can serve as the free end-to-end comparator where available. Retain screenshots and logs without private data.

## ARRIVE and operator study

Define a reference scenario and expected fields before opening either application: study design, groups, distinct experimental units, inclusion/exclusion criteria and timing, outcomes, decisions and reasons, reviewer, timestamps and protocol notes. Assess completeness (correct applicable fields / applicable fields), accuracy, provenance and change history; use a blinded reviewer of de-identified exports when practical. Distinguish documented randomization/blinding from procedures actually performed. Compare against a well-designed spreadsheet and checklist with the same required fields, not an artificially weak control.

If conducting a human usability/efficiency study, obtain the appropriate institutional ethics determination before recruiting or gathering identifiable data. Use randomized counterbalanced crossover (each operator uses both tools on matched but different equivalent scenarios), training and fixed instructions, record active time separately from elapsed recording time and task completion/errors. A pilot of 6–10 operators may estimate variance but is not a definitive power calculation. Determine sample size for confirmatory paired differences; account for participant, task and order effects. If no participant study, report single-operator timings explicitly as descriptive and avoid generalized usability claims.

## Statistical analysis

Prespecify two primary outcomes: usable video proportion and correct identity mapping. Report numerator/denominator, missing and failures. For independent groups use exact or Wilson CIs; for matched binary records use paired risk difference and McNemar test where appropriate; if correlated by session, use session-level summaries, clustered bootstrap or suitable mixed models. For duration error use paired differences, median absolute error, signed bias and confidence intervals; Bland–Altman only when comparing paired measurement methods against the same independently measured interval (account for repeated measures). For equivalence/noninferiority choose scientifically justified margins before confirmatory analysis, do not infer from nonsignificance. For time use paired difference or ratio, report order effects, and use participant-level/cluster-aware models if appropriate. Report descriptive estimates for all secondary endpoints, control multiplicity (Holm) for prespecified confirmatory families; do not treat individual frames as independent replicates. Retain failed runs in denominators; distinguish timeouts, missing data and not-run tests. Separate automated synthetic fixtures, physical hardware results and human evaluation in all tables.

## Outputs and reproducibility

Store manifest, immutable ground truth, raw logs, video checksums, tool versions, git commit and configuration; record run UTC timestamps, seed, platform, CPU/RAM, camera model, browser, storage, resolution/FPS/codec. Suggested directory: validation/{protocol,fixtures,raw,derived,figures,logs}. Deliver case-level CSV, summary CSV/JSON, test report, failures/limitations log, analysis scripts, plots in English and manuscript Methods draft. Create a prospective protocol snapshot prior to confirmatory collection; archive scripts and non-sensitive datasets in Zenodo as a separate record or a properly versioned linked deposit. No modifications to v0.15 tag or archived files. Publish additional code fixes in a separate release only after approval.

## Independent audit script

Requires Python 3.10+ and ffmpeg/ffprobe on PATH. The CSV manifest has one row per intended recording and arm, including missing files. Paths are absolute or relative to the manifest. Set target_duration_s to the nominal planned duration or explicitly documented independently measured interval; do not mix the two in one analysis. Set target_fps to requested FPS or leave blank. Use a new output directory each run. Example: `python BR_video_audit.py --manifest manifest.csv --out audit_run_001`. Exit code 1 indicates at least one non-ok recording; raw probe/decode logs, video_audit.csv and summary.json are retained. Audit long recordings in smaller batches if memory/time is limiting. It does not test the application, export accuracy, actual camera losses, or user workflow automatically.

## References

1. Luxem K, Sun JJ et al. Open-source tools for behavioral video analysis: Setup, methods, and best practices. eLife. 2023;12:e79305. https://doi.org/10.7554/eLife.79305
2. Percie du Sert N et al. The ARRIVE guidelines 2.0: Updated guidelines for reporting animal research. PLOS Biology. 2020;18:e3000410. https://doi.org/10.1371/journal.pbio.3000410
3. Percie du Sert N et al. Reporting animal research: Explanation and elaboration for the ARRIVE guidelines 2.0. PLOS Biology. 2020;18:e3000411. https://doi.org/10.1371/journal.pbio.3000411
4. FFmpeg ffprobe documentation. https://ffmpeg.org/ffprobe.html
5. Behaviour Record repository and documentation. https://github.com/raphaelluizlobo/Behaviour-Record

Limitations at preparation: the current main README was inspected, but the v0.15 source tag, individual test files and archived Zenodo record could not be reopened through the public web interface. Repository-specific adapters must be implemented against the local source. No hardware, comparator or participant validation has yet been performed in this session.
