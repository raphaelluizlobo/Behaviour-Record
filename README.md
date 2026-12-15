# Behaviour Record

Record behavioral experiments and keep each video linked to its animal, stage, day, and trial. Use a computer camera or pair a phone by QR code to film or control the recorder. Export trial records for analysis in ANY-maze, EthoVision XT, or BORIS.

## Version 0.16

The published [0.15 archive](https://doi.org/10.5281/zenodo.25207609) remains available. Back up the existing session before switching builds. Both Windows launchers use the same local application data directory.

### Camera checks

Choose 720p or 1080p at 30 fps in Mode. The browser can negotiate a fallback. Check the actual dimensions and live preview rate next to the target. Allow at least five seconds for stabilization. The recorder checks the central image four times per second. Near-black images and two seconds of identical samples block starting until the signal recovers. Static scenes can trigger this warning. During recording, warnings leave Stop available. The monitor applies to browser streams, not imported native phone clips.

The JSON media.timing section reports encoded frame timestamps, observed rate, maximum interval, nonpositive intervals and gaps above 1.5 target periods when a target is available. Preview callbacks, encoded frames and sensor exposures are different measurements.

### Scientific traceability

- Install FFmpeg and ffprobe before recording. Saving now probes the video and decodes its video stream before accepting a take, including in Auto mode. Allow extra processing time for long recordings. If verification fails, retain the browser download for recovery and retry. An incomplete or invalid upload cannot replace a completed take.
- Keep each video with its adjacent .json file. The record contains the five trial identifiers, take ID, preceding take when available, UTC times, capture settings, reported camera information, codec, dimensions, frame rates, decoded frame count and SHA-256. Device details depend on the browser. Stream timing and host clock readings are distinct from calibrated sensor timing.
- After server conversion, the .source file preserves the uploaded bytes and may require as much additional space as the upload. Copy it with the original media extension for playback. Auto pass-through uses the video itself as the source. Browser overlays and cropping may already be present. Retained uploads can contain uncropped imagery and audio. Restrict access accordingly.
- On the desktop choose **Export → JSON · SHA-256** before replacing a plan. The file contains current rows, all new take records for that plan and the active ARRIVE study including edit history. It may contain local paths, device labels and reviewer notes. Historical recordings retain their existing data. Missing historical hashes are never inferred. Compare a fresh SHA-256 digest with the stored value to detect changes. These editable records are not signed.
- CSV, TXT and XLSX imports now reject identical analysis, ID, stage, day and trial combinations after trimming whitespace. Repeated subjects remain valid across distinct combinations.

## Interface languages

Open **Language** at the top of the window. Each device remembers its own selection. The 16 options are English (United States), Portuguese (Brazil), Portuguese (Portugal), Spanish, French, German, Italian, Dutch, Simplified Chinese, Japanese, Korean, Hindi, Arabic, Russian, Bengali, and Vietnamese.

## Install on Windows

1. Install [64-bit Python 3.13 for Windows](https://www.python.org/downloads/windows/) with the `py` launcher. Make sure Microsoft Edge is installed.
2. On the repository home page, select **Code → Download ZIP**. Extract the entire ZIP file and open the folder containing `desktop.py` and `requirements.txt`.
3. In File Explorer, type `powershell` in that folder’s address bar and press Enter. Run these commands one at a time to create an environment, install the dependencies, and open the recorder.

   ```powershell
   py -3.13 -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe desktop.py
   ```

4. Allow camera access when Edge prompts you. To open the recorder again, run the last command from the same folder.
5. For recording, media verification and BORIS export, install FFmpeg and ffprobe with `winget install --id Gyan.FFmpeg -e`, then reopen PowerShell. To pair a phone across different networks, run `.\.venv\Scripts\python.exe bundle_internet.py work/toolchain` from the project folder and restart the recorder.

**Portable Windows package.** If you received the portable package, extract the entire folder and open **Behaviour Record 0.16.exe**. Keep the bundled utilities alongside the executable.

## Install on Linux (Ubuntu or Debian)

1. Use a graphical desktop with a Chromium-based browser set as your default. Open a terminal and install the system dependencies.

   ```sh
   sudo apt update
   sudo apt install git python3 python3-venv ffmpeg zenity xdg-utils
   ```

2. Download the project and open its directory.

   ```sh
   git clone https://github.com/raphaelluizlobo/Behaviour-Record.git
   cd Behaviour-Record
   ```

3. Create a Python environment and install the libraries.

   ```sh
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt
   ```

4. Run `.venv/bin/python linux_desktop.py` and allow camera access in your browser. Keep the terminal open during recording. After the last video has been saved, press **Ctrl+C** in the terminal to exit. For later sessions, return to the same directory and repeat this step.
5. By default, study data is stored in `~/.local/share/behaviour-record`. For QR pairing across different networks, install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) on your PATH. Local recording works offline.

The Linux edition is distributed as source code. Recording with a physical camera on Linux still awaits validation.

## Install on macOS

1. Install [Homebrew](https://brew.sh/) if needed. In Terminal, install Python and the media and QR pairing tools.

   ```sh
   brew install python@3.13 ffmpeg cloudflared
   ```

2. Download **Code → Download ZIP** from GitHub and extract the archive. In Terminal, type `cd ` followed by a space, drag the extracted folder from Finder into Terminal, and press Return.
3. Create the environment, install the dependencies and launch the recorder.

   ```sh
   "$(brew --prefix python@3.13)/bin/python3.13" -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt
   .venv/bin/python macos_desktop.py
   ```

4. Allow camera and microphone access in the browser when prompted. Select a video folder in the macOS folder picker and make a short test recording. Study data defaults to `~/Library/Application Support/Behaviour Record`.
5. Keep Terminal open during recording. After the last video is saved, press **Control-C** to quit. For later sessions, return to the extracted folder and run `.venv/bin/python macos_desktop.py`.

The macOS edition runs from source. Physical camera capture, microphone permissions, Finder integration and phone pairing await end-to-end verification on a Mac.

## Make your first recording

Choose your language, select **Simple** mode, and open **How to use** for the illustrated tutorial. Generate a plan, choose a video folder, enable the camera, and record a test trial. After stopping, check the filename and play the video before starting your experiment.

## Simple and ARRIVE modes

Choose a **Mode** at the top of the window, then open **How to use** beside it. Each step illustrates an action and highlights its control when available. **Previous** and **Next** navigate the tour. Choose **Skip tutorial** or press Escape to return to the recorder. Reopen **How to use** to start again. The examples run locally and keep your experiment data intact.

- **Simple** covers planning, choosing a video folder, setting up a camera or phone, framing, recording, selecting trials and exporting.
- **ARRIVE 2.0** covers planning, inclusion and exclusion criteria, experimental units, outcome measures, recording, marking a moment, reviewing a take, documenting decisions and downloading the study report.

The mode starts in **Simple** for new installations and existing 0.12 sessions. Choose **ARRIVE 2.0** for the active experimental plan. Both screens share the mode. Switching back to Simple hides the study tools and keeps the saved study.

Inside the ARRIVE bar, open **What is ARRIVE mode?** for an overview of planning, marking a recording and reviewing the results. The explanation is available offline in all 16 interface languages. From there, **How to use** starts the illustrated tutorial. [Official ARRIVE guidelines](https://arriveguidelines.org/arrive-guidelines)

1. Open **Study protocol** in the ARRIVE bar. Select an ARRIVE item, write the study-specific notes and save. All 21 items link to their official explanations. Item 3 records the inclusion and exclusion rules and when they were set. Use **Outcome measure** to enter one measure per line. Once trials exist, use **Group / Experimental unit** to assign each animal. Multiple animals may share an experimental unit. This version assigns one group and one unit per animal in the plan.
2. During live recording, tap **Mark moment** on the computer or paired phone. Recording continues. The confirmation shows the video time. When filming through the separate native camera application, add marks during playback after uploading the clip.
3. In **Review**, select a trial and take. Select a marked time to seek the video, then add or edit its note. The player can also mark its current position. For the current take, record each outcome decision, reason and reviewer. An exclusion or missing value needs a reason. Marking a moment leaves all outcome decisions to the reviewer. The report distinguishes pending reviews from confirmed inclusions. A new take requires review again.
4. **Study report → XLSX** exports the protocol entries, trial table, distinct included units per group and outcome, pending reviews, notes, video times, original filenames, reviewers and dated changes. Worksheet names and stable column headings are in English. Item titles follow the selected interface language. When a new plan replaces the old one, its predecessor remains available in the report selector. Restarting the same plan keeps its study and take history.

Moment notes and outcome decisions have separate Save buttons. If another device changes the study or starts recording while you are editing, a read-only draft lets you copy your text before closing the window.

The recording device uses its media clock for a live mark. A remote controller estimates the position from the synchronized recorder clock. Review in the browser uses the saved video, with a temporary viewing copy for formats such as WMV and AVI. The original stays in the selected folder. For blinded assessment, plan neutral identifiers and visible labels before capture. The study notes document the laboratory’s allocation and blinding procedures. [ARRIVE guidelines](https://arriveguidelines.org/arrive-guidelines) · [Official study plan](https://arriveguidelines.org/resources/study-plan)

## Record and find a video

1. Under **Experimental plan**, choose an analysis, name the stages, set days and trial counts, and enter an animal ID prefix. **Edit individual IDs** accepts exceptions. Generate the plan, or use **Import**.
2. Under **Video folder on PC**, click **Choose folder** and select a directory. The full destination appears below the preview. **Open folder** opens that directory in Explorer. The PC remembers the choice. It applies to future takes. The first-use destination is `%LOCALAPPDATA%\Behaviour Record\data\videos`. Older sessions run from Start.cmd use the `dados\videos` directory beside server.py.
3. Select the fields under **Text on video**. Enable the camera on the device that will film and allow camera access when Windows or the phone asks. The preview shows the crop and the identifying overlay. Select the desired recording source.
4. Click **Start recording**. Both screens display elapsed time. **Stop recording** sends the take for saving in the chosen PC folder. Keep both windows open until the video filename appears beside the trial. Explicit format selection and sharpening may require additional processing after Stop. If saving fails, the source device offers **Retry upload** and **Download local copy**.
5. **Previous trial** lets you return to an earlier animal or trial. **Record trial again** saves a new take. **Restart plan** returns the whole plan to pending after confirmation. Expand **Previous recordings** in a trial row to see earlier files. Changing the destination leaves those files where they were recorded.

## Image, sound and file format

New filenames contain the analysis, animal ID, stage, day and trial. If the name already exists in the chosen folder, a new take uses the next available number in parentheses, starting at (2). Existing files keep their names.

If a webcam is detected but its requested mode fails to start, Behaviour Record retries 720p, 480p and the device default. If all modes fail, close any other app using that camera, check its hardware switch and allow camera access for desktop apps in Windows. The built-in Windows Camera app can help identify whether the device is delivering frames. [Windows camera troubleshooting](https://support.microsoft.com/pt-br/windows/hardware/camera/camera-doesn-t-work-in-windows)

Use the toolbar below the preview to switch between effects, cropping, audio and format. The sliders preview adjustments as you drag. The sharpness preview approximates the sharpening applied by FFmpeg during encoding. Open **Crop** to draw a rectangle on the full camera frame. Drag inside to move it, use its corners to resize it, or expand the numeric margins for keyboard adjustments. **Apply crop** saves the selection. Zoom magnifies the retained region. Labels are drawn on the final frame.

**Record microphone** uses the microphone on the filming device. Leave it off for a silent trackless recording. Enable it before starting a take. For ultrasonic vocalizations or force measurements, use the protocol-specific acquisition hardware and keep its timestamps for alignment with the video.

**Auto** uses the browser’s native recording format, normally MP4 or WebM. For desktop output frames at least 1080 pixels high, the browser now prefers VP8/WebM when supported. Select MP4 explicitly if required by downstream software. This converts on save and keeps the uploaded .source bytes. The app requests a canvas frame after each video-driven paint on browsers supporting manual capture. It preserves variable frame timing. For explicit AVI, WMV, MP4, MOV, MKV, WebM or sharpening, the app uses a local FFmpeg installation with the corresponding encoders. It detects ffmpeg.exe beside the executable, on PATH or in a standard Gyan.FFmpeg WinGet installation. [FFmpeg for Windows](https://ffmpeg.org/download.html#build-windows)

## Phone connection

### Internet QR for iPhone and Android

1. Connect the PC and phone to the internet. The PC can use Ethernet or Wi-Fi and the phone can use Wi-Fi, 4G or 5G. The desktop prepares the Internet QR at launch. Open **Connect a phone** to see it. If the connection failed, choose **Create Internet QR** to retry. Keep the PC awake and the app open.
2. Once the QR appears, scan it with the phone camera and open the link in Safari or Chrome. **Control Behaviour Record** operates the experimental plan and the PC camera. **Use phone as camera** streams the preview and lets the PC start and stop a recording. Allow the camera and, if needed, microphone. Keep the page in the foreground until the PC shows the filename.
3. Click **Disconnect Internet link** when finished. The next session gets a new QR. The QR contains the session credential, so share it only with the intended operator.

The supplied Windows x64 connector opens an outbound Cloudflare Quick Tunnel. A public HTTPS check must reach this instance before the QR appears. The phone uses its browser and needs no account, app or certificate installation. Cloudflare carries controls, previews and video uploads while the session is open. The final files are saved on the PC. The connector requires outbound TCP 7844 and access to the provider over HTTPS. Temporary Quick Tunnels have no uptime guarantee. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

The phone sends recordings in chunks of up to 4 MiB. If the connection drops, keep the camera page open, reconnect and use **Retry upload** if shown. The PC reports the last accepted position for the current take. If the session has ended, use **Download local copy** on the still-open phone page to keep the recording.

The desktop uses the Internet QR for phone pairing. Disconnecting keeps the link closed until you request a new one or restart the program. Recording on the PC works offline.

## Import and export

**Export** is available with the Trials table collapsed. Open **Trials** to inspect individual rows. XLSX, CSV and tab-separated TXT contain one row per trial with the headers `analysis,id,stage,trial,day`, the current video filename, folder and duration. Import also accepts `analise` and `dia` and recreates the experimental plan.

| Destination | How to use the export |
| --- | --- |
| ANY-maze | Extract the ZIP. In the experiment protocol enable your own animal IDs and manual scheduling, register the same animals and allow the planned number of trials. Choose **Experiment → Import tests** and select **tests.csv**. Each row schedules its animal in the original order. For protocols with the text test fields **BR Analysis**, **BR Stage**, **BR Day** and **BR Trial**, import **tests-with-fields.csv** instead. It is included when all field values fit the 80-character limit. Import one schedule only. Use **trial-reference.xlsx** to assign each video in the prerecorded-video workflow. [Test import](https://www.anymaze.co.uk/help/any-maze_import_tests.htm) · [Video tracking](https://www.any-maze.com/support/guides/tracking-in-pre-recorded-videos/) |
| EthoVision XT | Create the planned rows and matching text independent variables in **Setup → Trial List**. Arrange them as **Animal ID, Analysis, Stage, Day, Trial**. Copy the Excel **Trial List** data cells below the headings, then paste into the first matching cell. Use the **Videos** worksheet to assign the files for prerecorded acquisition. [Noldus Trial List](https://noldus.com/shared/resources/book/noldus-product-documentation/chapter/ethovision-xt/page/ethovision-xt-19-trial-list-edit-the-trial-list) |
| BORIS | Open **Behaviour-Record.boris** as a project, or import its observations into an existing project. Each trial with a current recording becomes a media observation with its animal ID, analysis, stage, day and trial. Observation numbers refer to the original table rows. Define your ethogram to begin scoring. The exporter reads metadata from the actual files via ffprobe and identifies any unreadable file. The project references the original PC paths. [BORIS observations guide](https://www.boris.unito.it/user_guide/managing_observations/) |

All three profiles refer to the current take for a trial. Prior takes stay available in the recorder. Keep the media files accessible to the analysis program. The flag artwork is bundled locally under the MIT license. [flag-icons](https://github.com/lipis/flag-icons)

## Catalogue and sources

This release has 79 selectable entries covering named assays, protocol variants and observation modes. Search a full name or code and group by name, animal or research area. The app uses short catalogue codes where terminology varies between labs. The species listed are typical recorded uses. **Custom analysis** accepts further paradigms and local variants. Catalogue entries configure recording and identification. Analysis of freezing, locomotion or other outcomes takes place in the researcher’s scoring workflow.

- **Fear learning and memory.** Fear Conditioning, Contextual Fear Conditioning, Cued Fear Conditioning, Delay Fear Conditioning, Trace Fear Conditioning, Fear Extinction and Fear-Potentiated Startle have separate entries. Context and cue describe what predicts the event. Delay and trace describe the timing between signals. The timing categories can overlap with cued conditioning. [Methods of Behavior Analysis in Neuroscience](https://www.ncbi.nlm.nih.gov/books/NBK5223/) · [Duke-NUS Behavioural Phenotyping Core](https://www.duke-nus.edu.sg/research/research-facilities/behavioural-phenotyping-core-facility)
- **Rodent behaviour.** Spatial memory, object recognition, operant learning, social interaction, affect-related behaviour, activity, sensory and motor function. [Minnesota Mouse Behavior Core](https://med.umn.edu/neuroscience/research/mouse-behavior-core/testing-options) · [Indiana University Behavioral Phenotyping Core](https://medicine.iu.edu/service-cores/facilities/behavioral-phenotype/capabilities) · [UCLA Behavioral Testing Core](https://btc.psych.ucla.edu/wp-content/uploads/sites/138/2020/12/All_Tests_Poster.pdf) · [West Virginia University Rodent Behavior Core](https://animal.research.wvu.edu/files/d/f28bca1e-c7c2-4308-b2a4-3e6d86c22c6d/rodent-behavior-core-sop.pdf)
- **Zebrafish.** Novel tank exploration, shoaling, mirror response, and visual or motor responses. [Zebrafish behaviour phenotyping](https://pmc.ncbi.nlm.nih.gov/articles/PMC3629777/) · [Zebrafish visual behaviour](https://pmc.ncbi.nlm.nih.gov/articles/PMC7341899/)
- **Invertebrates.** Fly locomotion and courtship, nematode movement and chemotaxis, honey bee proboscis extension and dance observation. [Drosophila behaviour](https://pubmed.ncbi.nlm.nih.gov/27730591/) · [C. elegans assays](https://pmc.ncbi.nlm.nih.gov/articles/PMC3128206/) · [Honey bee conditioning](https://pmc.ncbi.nlm.nih.gov/articles/PMC6057764/) · [Honey bee dance observation](https://pmc.ncbi.nlm.nih.gov/articles/PMC5934941/)
- **Other vertebrates.** Novelty and approach assays, tonic immobility in birds, eyeblink conditioning in rabbits, and cognitive testing in nonhuman primates. [Cattle temperament](https://doi.org/10.5680/mcpb015) · [Canine behaviour](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2024.1455574/full) · [Poultry fear tests](https://static.cambridge.org/content/id/urn%3Acambridge.org%3Aid%3Aarticle%3AS0962728623000970/resource/name/S0962728623000970sup001.pdf) · [Primate memory tasks](https://pmc.ncbi.nlm.nih.gov/articles/PMC5890935/) · [Primate detour reaching](https://pmc.ncbi.nlm.nih.gov/articles/PMC6426242/)


## Development

Install requirements-dev.txt for Windows builds. Run build.cmd for the Windows executable. Linux uses linux_desktop.py. Automated checks are in tests/.

## Scientific citation

When reporting a study, cite the software version used and record the acquisition settings alongside the trial data. The repository provides machine-readable authorship and version metadata in [CITATION.cff](CITATION.cff). Until a version-specific DOI is available, use the scientific title below, version 0.16 and the [repository URL](https://github.com/raphaelluizlobo/Behaviour-Record).

**Behaviour Record: A cross-platform software for standardized video acquisition, experimental documentation, and reproducibility in behavioral research**

Author: Lobo, R. L. S. S. · Universidade de São Paulo (USP) · [ORCID](https://orcid.org/0000-0002-0900-3609).

## License

The original Behaviour Record code is available under the [MIT License](LICENSE). Third-party components retain their respective licenses. See the [dependency notices](PUBLICATION.md).

## Reporting and validation limits

ARRIVE 2.0 mode helps researchers document their decisions, including inclusion and exclusion criteria. The researcher defines the criteria, records occurrences and explains exclusions. Completing the form does not establish full compliance with the [ARRIVE guidelines](https://arriveguidelines.org/arrive-guidelines). Review the study and manuscript against the guidelines before submission.

Source launchers are available for Linux and macOS. The 14 automated scripts passed on Windows. See the [audit report](validation016/final-audit/README.md). macOS hardware workflows remain unvalidated. Physical camera acquisition, phone pairing, audio, browser permissions and a full recording-to-export session still require validation on representative Linux systems. All three formats passed file checks. BORIS 10.0.2 also read the project and played the 20 test clips. Compatibility with a specific installed analysis program should be checked using a pilot trial. The software records and organizes video for downstream analysis.
