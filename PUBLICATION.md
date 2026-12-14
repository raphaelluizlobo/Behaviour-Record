# Publication notes for version 0.15

## Software rights and dependencies

The project author reports sole authorship of the original code. Institutional agreements and ownership of individual upstream components require separate consideration. MIT is a suitable candidate for the original code once the rights holder authorizes it. The repository currently grants no project-wide MIT license.

| Component | License or distribution consideration |
| --- | --- |
| QR encoder and flag artwork | MIT. Retain the respective copyright notices in QR-LICENSE.txt and flags/LICENSE. |
| CPython | Python Software Foundation license and incorporated notices. Preserve the runtime license with binary distributions. |
| openpyxl 3.1.5 and et_xmlfile 2.0.0 | MIT |
| cryptography 49.0.0 | Apache-2.0 OR BSD-3-Clause. Preserve notices for included native code as well. |
| cffi 2.1.1 and pycparser 3.12 | MIT-0 and BSD-3-Clause, respectively, according to the installed distributions. |
| PyInstaller 6.19.0 | GPL with the bootloader distribution exception. |
| cloudflared | Apache-2.0. The Windows build includes the connector and its license. Review bundled Go component notices before distributing it. |
| FFmpeg and ffprobe | Installed separately in the prepared ZIP workflow. License terms depend on build configuration. |

Before authorizing a release, confirm author identifiers, affiliation, institutional rights and binary notices. Validate the packaged application on a clean Windows system and perform the Linux hardware checks listed in the README. Retain version 0.15 until these checks and the release criteria for 1.0 are complete.

[MIT license](https://opensource.org/license/mit) · [PyInstaller license](https://pyinstaller.org/en/stable/license.html) · [FFmpeg licensing](https://ffmpeg.org/legal.html) · [Zenodo GitHub metadata](https://help.zenodo.org/docs/github/describe-software/zenodo-json/)

## Privacy review

The tracked text snapshot was screened for common GitHub and AWS key patterns, PEM private-key material and absolute user home paths. The PEM marker in the certificate parser is a delimiter. No matching credential material or personal home paths were identified in that scan. Local session data, generated certificates, videos and build logs are excluded from this publication commit.

## Automated verification on Windows

All 12 repository test scripts exited successfully on 2026-12-14 against application code at 5006537. The fixtures cover simulated browser and phone flows, generated export files, and actual media conversion. Hardware trials and import into commercial analysis software were outside this run.

| Script | Exit code |
| --- | --- |
| verify-behaviour-theme.cjs | 0 |
| verify-behaviour-ux.cjs | 0 |
| verify-behaviour.cjs | 0 |
| verify-camera-fallback06.cjs | 0 |
| verify-catalog.cjs | 0 |
| verify-phone06.cjs | 0 |
| verify-qr-retake.cjs | 0 |
| verify.cjs | 0 |
| verify-analysis-export.py | 0 |
| verify-arrive.py | 0 |
| verify-internet.py | 0 |
| verify-outputs06.py | 0 |
