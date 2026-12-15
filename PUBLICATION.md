# Publication notes for version 0.16

## Software rights and dependencies

The author confirms sole authorship and ownership of the original code and has authorized its distribution under MIT. The grant covers original project code. Upstream components retain the licenses below.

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

This release distributes source code only. Before distributing a Windows binary, review the bundled dependency notices and test on a clean machine. Linux and macOS hardware validation remains pending.

## Automated checks

All 14 test scripts passed in one Windows run on 15 December 2026. See [results](validation016/final-audit/suite.csv) and [scope](validation016/final-audit/README.md). The original study used development revision 4a5761f. Maintenance changes and regression results are documented separately.

## Archive preparation

The [Zenodo DOI for version 0.15](https://doi.org/10.5281/zenodo.25207609) identifies the previous release. For version 0.16, cite the [tagged source](https://github.com/raphaelluizlobo/Behaviour-Record/releases/tag/v0.16) until its own DOI is available.
