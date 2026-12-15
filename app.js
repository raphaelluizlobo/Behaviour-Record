const $ = (id) => document.getElementById(id);
let locale = Object.hasOwn(translations, localStorage.locale) ? localStorage.locale : 'en';
const t = (key) => translations[locale][key] ?? translations.en[key] ?? key;
const fieldKeys = {analise: 'analysis', id: 'id', stage: 'stage', trial: 'trial', dia: 'day'};
const keys = Object.keys(fieldKeys);
const client = sessionStorage.client || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
sessionStorage.client = client;
if (/^#[A-Za-z0-9_-]{32}$/.test(location.hash)) {
  sessionStorage.token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
}
const token = sessionStorage.token || '';
const cameraLabel = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'phone' : 'computer';
let state = {rows: [], fields: keys.slice(1), clients: {}, links: []};
let stream, recorder, recordedJob, pending, lastJob;
let cameraBusy = false, uploading = false, commandBusy = false;
let paintGeneration = 0;
let version = 0, shownVersion = 0, page = 0, viewKey = '';
let lastSelectedAnalysis;
let connectionState = 'connecting';
let snapshotClock = 0, recordingClock = 0;
const pageSize = 25;
const idPageSize = 12;
const editedIds = new Map();
let idPage = 0;
const canvas = $('preview');
const video = $('video');
const ctx = canvas.getContext('2d');
const report = (message = '') => { $('message').textContent = message; };

async function request(path, method = 'GET', body, headers = {}) {
  const response = await fetch('/api/' + path, {
    method, body, headers: {Authorization: 'Bearer ' + token, ...headers}
  });
  if (!response.ok) {
    const {error, detail} = await response.json().catch(() => ({}));
    throw Error([t(Object.hasOwn(translations.en, error) ? error : 'operationFailed'), detail].filter(Boolean).join(' · '));
  }
  return response;
}

async function update(path, method, body, headers) {
  const sequence = ++version;
  const sent = performance.now();
  const response = await request(path, method, body, headers);
  const snapshot = await response.json();
  if (snapshot.sequence > shownVersion || (snapshot.sequence === undefined && sequence > shownVersion)) {
    shownVersion = snapshot.sequence ?? sequence;
    state = snapshot;
    snapshotClock = (sent + performance.now()) / 2;
    render();
  }
  return snapshot;
}

const post = (path, body = {}) => update(path, 'POST', JSON.stringify(body), {'Content-Type': 'application/json'});
function run(action) {
  return async (...args) => {
    try {
      report();
      await action(...args);
    } catch (error) {
      report(error.message);
    }
  };
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const normalize = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const protocolMatches = (value, key) => Object.values(translations).some(strings => normalize(strings[key]) === value);
const defaultStage = (index) => index === 0 ? t('acquisition') : t('stage') + ' ' + (index + 1);

function profile(analysis = $('analysis').value) {
  const assay = findAssay(analysis);
  if (assay) return [assay.hint === 'hintFast' ? 60 : 30, t(assay.hint)];
  const value = normalize(analysis);
  if (/mwm|morris|aquatico/.test(value)) return [30, t('hintMwm')];
  if (protocolMatches(value, 'night') || /nocturn|noturn|escuro|infrared|night|dark/.test(value)) return [30, t('hintNight')];
  if (protocolMatches(value, 'fast') || /rapido|reflex|rapid|fast/.test(value)) return [60, t('hintFast')];
  if (protocolMatches(value, 'openField') || protocolMatches(value, 'plusMaze') || /aberto|cruz|open field|plus maze/.test(value)) return [30, t('hintArena')];
  return [30, t('hintGeneral')];
}

function stageInputs() {
  const existing = [...$('stages').children];
  const count = Math.min(100, Math.max(0, Math.trunc(Number($('stageCount').value))));
  existing.slice(count).forEach(row => row.remove());
  for (let index = existing.length; index < count; index++) {
    const row = element('div');
    row.className = 'stage-row';
    const name = element('input');
    name.value = defaultStage(index);
    name.required = true;
    name.maxLength = 100;
    const day = element('input');
    day.value = String(index + 1);
    day.maxLength = 100;
    day.required = true;
    const nameLabel = element('label', t('stage') + ' ' + (index + 1));
    const dayLabel = element('label', t('day'));
    nameLabel.append(name);
    dayLabel.append(day);
    row.append(nameLabel, dayLabel);
    $('stages').append(row);
  }
}

function suggestedId(index) {
  return $('idPrefix').value.trim() + String(index + 1).padStart(4, '0');
}

function renderAnimalIds() {
  const count = Math.min(10000, Math.max(0, Math.floor(Number($('animals').value))));
  const pages = Math.max(1, Math.ceil(count / idPageSize));
  idPage = Math.min(idPage, pages - 1);
  $('id-example').textContent = count ? editedIds.get(0) || suggestedId(0) : '';
  $('id-pages').hidden = pages === 1;
  $('id-back').disabled = idPage === 0;
  $('id-next').disabled = idPage + 1 === pages;
  $('id-page').textContent = (idPage + 1) + ' / ' + pages;
  const start = idPage * idPageSize;
  const list = $('animal-id-list');
  list.replaceChildren();
  for (let index = start; index < Math.min(start + idPageSize, count); index++) {
    const label = element('label', t('id') + ' ' + (index + 1));
    const input = element('input');
    input.maxLength = 100;
    input.value = editedIds.get(index) || suggestedId(index);
    input.placeholder = suggestedId(index);
    input.addEventListener('input', () => {
      const value = input.value.trim();
      if (value && value !== suggestedId(index)) editedIds.set(index, value);
      else editedIds.delete(index);
      if (index === 0) $('id-example').textContent = value || suggestedId(index);
    });
    input.addEventListener('blur', () => { input.value = editedIds.get(index) || suggestedId(index); });
    label.append(input);
    list.append(label);
  }
}

function createPlan(event) {
  event.preventDefault();
  const analise = $('analysis').value.trim();
  const animals = Number($('animals').value);
  const trials = Number($('trials').value);
  const stages = [...$('stages').children].map(row => [...row.querySelectorAll('input')].map(input => input.value.trim()));
  if (animals * trials * stages.length > 10000) throw Error(t('limit'));
  const ids = Array.from({length: animals}, (_, index) => editedIds.get(index) || suggestedId(index));
  if (new Set(ids).size !== animals) {
    throw Error(t('uniqueIds'));
  }
  if (state.rows.length && !confirm(t('replace'))) return;
  const rows = [];
  for (const [stage, dia] of stages) {
    for (const id of ids) {
      for (let trial = 1; trial <= trials; trial++) rows.push({analise, id, stage, trial, dia});
    }
  }
  page = 0;
  return post('plan', {rows});
}

function draw() {
  if (!stream || !video.videoWidth) return;
  paintSource(recordedJob?.capture || previewSettings());
  const row = recordedJob?.row || state.rows[state.selected];
  const fields = recordedJob?.fields || state.fields;
  if (!row || !fields.length) return;
  const size = Math.max(14, Math.round(Math.min(canvas.width, canvas.height) * 0.029));
  const padding = Math.ceil(size * 0.55);
  const lineHeight = Math.ceil(size * 1.38);
  ctx.font = '600 ' + size + 'px system-ui';
  const overlayLocale = recordedJob?.locale || locale;
  const overlayStrings = translations[overlayLocale] || translations.en;
  ctx.direction = overlayLocale === 'ar' ? 'rtl' : 'ltr';
  ctx.textAlign = 'start';
  const lines = fields.map(key => overlayStrings[fieldKeys[key]] + '  ' + row[key]);
  const maxTextWidth = canvas.width - padding * 4;
  const width = Math.min(maxTextWidth, Math.max(...lines.map(line => ctx.measureText(line).width)));
  const left = canvas.width - width - padding * 3;
  const top = canvas.height - lines.length * lineHeight - padding * 3;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(left, top, width + padding * 2, lines.length * lineHeight + padding * 2);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  const textX = left + padding + (overlayLocale === 'ar' ? width : 0);
  lines.forEach((line, index) => ctx.fillText(line, textX, top + padding + lineHeight * (index + 0.5), maxTextWidth));
}

let cameraReady = false;
let monitorTimer;
let previewFrames = 0;
let frameRateTarget = 0;

function monitorCamera() {
  const sample = document.createElement('canvas');
  sample.width = 64;
  sample.height = 36;
  const pixels = sample.getContext('2d', {willReadFrequently: true});
  const start = performance.now();
  let last = start;
  let changed = start;
  let previous;
  let healthySince = start;
  let frameStart = previewFrames;
  let measured = 0;
  const resolution = video.videoWidth + ' × ' + video.videoHeight;
  monitorTimer = setInterval(() => {
    const now = performance.now();
    if (now - last >= 950) {
      measured = (previewFrames - frameStart) * 1000 / (now - last);
      frameStart = previewFrames;
      last = now;
    }
    pixels.drawImage(canvas, 0, 0, 64, 36);
    const data = pixels.getImageData(0, 0, 64, 36).data;
    let sum = 0;
    let difference = 0;
    // Ignore the lower strip and edges where labels may be drawn.
    for (let y = 6; y < 30; y++) {
      for (let x = 8; x < 56; x++) {
        const i = (64 * y + x) * 4;
        for (let k = i; k < i + 3; k++) {
          sum += data[k];
          if (previous) difference += Math.abs(data[k] - previous[k]);
        }
      }
    }
    previous = data;
    if (difference > 0) changed = now;
    const dark = sum / (48 * 24 * 3) < 5;
    const frozen = now - changed >= 2000;
    if (dark || frozen || !measured) healthySince = now;
    cameraReady = now - start >= 5000 && now - healthySince >= 1000;
    const warning = dark ? t('darkFrame') : frozen ? t('stillFrame') : !cameraReady ? t('warming') : '';
    const rate = measured.toFixed(1) + ' / ' + frameRateTarget + ' fps';
    $('actual').textContent = [resolution, rate, warning].filter(Boolean).join(' · ');
    $('actual').style.color = warning || measured < frameRateTarget * 0.9 ? '#d97706' : '';
  }, 250);
}

let manualTrack;
let backgroundTimer;

function paintFrame() {
  previewFrames++;
  draw();
  manualTrack?.requestFrame();
}

// Hidden tabs may suspend presentation callbacks even while the camera decodes.
function monitorBackground(track) {
  const fps = track.getSettings().frameRate || frameRateTarget;
  let decoded;
  backgroundTimer = setInterval(() => {
    if (!document.hidden || !stream || video.readyState < 2) return;
    const current = video.getVideoPlaybackQuality?.().totalVideoFrames;
    if (current && current === decoded) return;
    decoded = current;
    paintFrame();
  }, 1000 / fps);
}

function schedulePaint(generation) {
  const paint = () => {
    if (!stream || generation !== paintGeneration) return;
    if (!document.hidden) paintFrame();
    schedulePaint(generation);
  };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(paint);
  else requestAnimationFrame(paint);
}

async function openCamera(deviceId) {
  if (state.job || cameraBusy) return;
  if (!navigator.mediaDevices?.getUserMedia) throw Error(t('secureCamera'));
  cameraBusy = true;
  try {
    closeCamera();
    const mode = $('mode').value;
    const fps = mode === 'auto' ? profile(state.rows[state.selected]?.analise)[0] : mode === '720p30' ? 30 : Number(mode);
    frameRateTarget = fps;
    const small = mode === '720p30' || fps === 24;
    const constraints = {width: {ideal: small ? 1280 : 1920},
      height: {ideal: small ? 720 : 1080}, frameRate: {ideal: fps, max: fps}};
    if (deviceId) constraints.deviceId = {exact: deviceId};
    else if (cameraLabel === 'phone') constraints.facingMode = {ideal: 'environment'};
    const which = deviceId ? {deviceId: {exact: deviceId}} : cameraLabel === 'phone' ? {facingMode: {ideal: 'environment'}} : {};
    const modes = [constraints, {...which, width: 1280, height: 720, frameRate: 30},
      {...which, width: 640, height: 480, frameRate: 30}, which];
    let opened;
    for (const mode of modes) {
      try {
        opened = await navigator.mediaDevices.getUserMedia({video: mode, audio: false});
        break;
      } catch (error) {
        if (error.name === 'NotAllowedError') throw Error(t('allowDeviceCamera'));
        if (!['OverconstrainedError', 'NotReadableError', 'AbortError'].includes(error.name)) throw error;
        if (mode === modes.at(-1)) throw Error(t('cameraNoFrames'));
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
    stream = opened;
    video.srcObject = stream;
    await video.play();
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const track = stream.getVideoTracks()[0];
    track.addEventListener('ended', () => {
      if (stream !== opened) return;
      if (recorder?.state === 'recording') recorder.stop();
      closeCamera();
      report(t('cameraLost'));
    });
    const settings = track.getSettings();
    $('actual').textContent = [video.videoWidth + ' × ' + video.videoHeight,
      settings.frameRate ? Math.round(settings.frameRate) + ' fps' : ''].filter(Boolean).join(' · ');
    canvas.hidden = false;
    $('placeholder').hidden = true;
    $('camera').textContent = t('disable');
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput');
    $('devices').replaceChildren(...devices.map((device, index) =>
      new Option(device.label || t('camera') + ' ' + (index + 1), device.deviceId)));
    $('devices').value = settings.deviceId || devices[0]?.deviceId || '';
    $('devices').hidden = devices.length < 2;
    schedulePaint(paintGeneration);
    monitorCamera();
    monitorBackground(track);
  } catch (error) {
    closeCamera();
    throw error;
  } finally {
    cameraBusy = false;
  }
  await heartbeat();
}

function closeCamera() {
  clearInterval(monitorTimer);
  clearInterval(backgroundTimer);
  cameraReady = false;
  paintGeneration++;
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  video.srcObject = null;
  canvas.hidden = true;
  $('placeholder').hidden = false;
  $('devices').hidden = true;
  $('camera').textContent = t('enable');
  $('actual').textContent = '';
}

async function begin(job) {
  lastJob = job.id;
  if (!cameraReady || !stream || !canvas.captureStream || !window.MediaRecorder) {
    report(t('cameraUnavailable'));
    post('release', {id: job.id, client}).catch(error => report(error.message));
    return;
  }
  let capture;
  let microphone;
  try {
    if (job.capture?.sound) microphone = await navigator.mediaDevices.getUserMedia({audio: true, video: false});
    if (state.job?.id !== job.id) throw Error(t('operationFailed'));
    recordedJob = job;
    draw();
    // Paint is already paced by video frames. Avoid a second sampling clock.
    if (window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame) {
      capture = canvas.captureStream(0);
      manualTrack = capture.getVideoTracks()[0];
    } else {
      capture = canvas.captureStream();
    }
    microphone?.getAudioTracks().forEach(track => capture.addTrack(track));
    const types = job.capture?.sound
      ? ['video/mp4;codecs=avc1.420034,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm']
      : ['video/mp4;codecs=avc1.420034', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'];
    // Desktop H.264 initialization can stall the first frames at 1080p.
    // Keep the requested output format separate from the browser encoder.
    if (cameraLabel === 'computer' && canvas.height >= 1080) {
      const vp8 = types.findIndex(type => type.includes('codecs=vp8'));
      if (vp8 > 0) types.unshift(...types.splice(vp8, 1));
    }
    const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
    const options = {mimeType, videoBitsPerSecond: 6_000_000};
    const recording = new MediaRecorder(capture, options);
    let started;
    recording.onstart = () => { recordingClock = started = performance.now(); };
    const chunks = [];
    recording.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    recording.onerror = event => report(t('recordFailed'));
    recording.onstop = () => {
      manualTrack = undefined;
      capture.getTracks().forEach(track => track.stop());
      recorder = undefined;
      recordedJob = undefined;
      recordingClock = 0;
      pending = {id: job.id, fileStem: job.fileStem, durationMs: started === undefined ? 0 : Math.round(performance.now() - started),
        blob: new Blob(chunks, {type: recording.mimeType || mimeType})};
      if (pending.blob.size) sendVideo();
      else report(t('emptyVideo'));
      render();
    };
    recording.start(1000);
    recorder = recording;
    post('started', {id: job.id, client}).catch(error => report(error.message));
  } catch (error) {
    microphone?.getTracks().forEach(track => track.stop());
    manualTrack = undefined;
    capture?.getTracks().forEach(track => track.stop());
    recordedJob = undefined;
    report(error.message);
    post('release', {id: job.id, client}).catch(failure => report(failure.message));
  }
}

async function sendVideo() {
  if (!pending?.blob.size || uploading) return;
  uploading = true;
  try {
    const headers = {
      'Content-Type': pending.blob.type, 'X-Job': pending.id, 'X-Client': client, 'X-Duration-Ms': String(pending.durationMs)
    };
    if (state.internetPhone) await sendInternetVideo(pending.blob, headers);
    else await update('video', 'POST', pending.blob, headers);
    pending = undefined;
    report(t('saved'));
  } catch (error) {
    report(t('uploadFailed') + ' ' + error.message);
  } finally {
    uploading = false;
    render();
  }
}

async function sendInternetVideo(blob, headers) {
  const partSize = 4 * 1024 * 1024;
  let offset = 0;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  while (true) {
    const sending = offset < blob.size;
    let result;
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await request(sending ? 'video-part' : 'video-finish', 'POST',
          sending ? blob.slice(offset, offset + partSize) : undefined,
          {...headers, 'X-Offset': String(offset), 'X-Total': String(blob.size)});
        result = await response.json();
        break;
      } catch (error) {
        if (attempt >= 2) throw error;
        await pause(1000 * (attempt + 1));
      }
    }
    if (result.saved) return;
    if (result.processing) await pause(900);
    else if (Number.isSafeInteger(result.offset) && result.offset >= 0 && result.offset <= blob.size) {
      offset = result.offset;
    } else throw Error(t('uploadFailed'));
  }
}

function save(blob, name) {
  const anchor = element('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}

let internetImageLink, internetImageURL, internetBusy = false, internetMessage = '';
function renderInternet() {
  const link = state.internetLink;
  if (!link && internetImageLink && !internetBusy) internetMessage = t('internetUnavailable');
  $('internetStart').hidden = Boolean(link);
  $('internetStop').hidden = !link;
  const checking = state.internetStatus === 'internetChecking';
  $('internetStart').disabled = internetBusy || checking;
  $('internetStop').disabled = internetBusy;
  $('internetNotice').textContent = internetMessage || (link ? t('internetScan') : state.internetStatus ? t(state.internetStatus) : '');
  if (link === internetImageLink) return;
  internetImageLink = link;
  $('internetQR').hidden = true;
  if (internetImageURL) URL.revokeObjectURL(internetImageURL);
  if (!link) return;
  request('internet-qr').then(response => response.blob()).then(blob => {
    if (internetImageLink !== link) return;
    internetImageURL = URL.createObjectURL(blob);
    $('internetQR').src = internetImageURL;
    $('internetQR').hidden = false;
  }).catch(error => {
    if (internetImageLink === link) {
      internetImageLink = undefined;
      $('internetNotice').textContent = error.message;
    }
  });
}
async function setInternet(open) {
  internetBusy = true;
  internetMessage = open ? t('internetChecking') : '';
  renderInternet();
  try {
    await post(open ? 'internet-start' : 'internet-stop');
    internetMessage = '';
  } catch (error) { internetMessage = error.message; }
  finally { internetBusy = false; renderInternet(); }
}
$('internetStart').onclick = () => setInternet(true);
$('internetStop').onclick = () => setInternet(false);
function render() {
  const {job, rows, selected, source, clients} = state;
  renderCapture();
  renderStudy();
  syncTutorial();
  $('camera').textContent = t(stream ? 'disable' : 'enable');
  const connection = $('connection');
  if (connection.dataset.state !== connectionState) connection.dataset.state = connectionState;
  if (connection.textContent !== t(connectionState)) connection.textContent = t(connectionState);
  $('languageButton').disabled = $('locale').disabled = Boolean(job);
  if (job?.source === client && lastJob !== job.id && job.status === 'starting') begin(job);
  if (job?.status === 'stopping' && recorder?.state === 'recording') recorder.stop();
  if (!job && recorder?.state === 'recording') recorder.stop();
  $('status').textContent = uploading ? t('saving') : job?.native ? t('awaitClip') : job?.status === 'starting' ? t('starting') : job?.status === 'stopping' ?
    t('stopping') : job ? t('recording') : t('idle');
  const record = $('record');
  record.classList.toggle('recording', Boolean(job));
  record.textContent = t(job ? 'stop' : rows[selected]?.video ? 'retake' : 'start');
  if (job?.native || (!job && state.sourceDevice?.native)) record.textContent = t(job ? 'awaitClip' : 'prepareClip');
  record.disabled = commandBusy || (job ? job.status === 'stopping' : !rows.length || state.sourceDevice?.warming || (source === client && stream && !cameraReady) || !clients[source] || Boolean(pending) || liveEdits.size > 0);
  if (job?.native) record.disabled = true;
  const ownClip = job?.native && job.source === client;
  if (ownClip && !phoneMode && $('phoneRole').open) {
    phoneMode = document.body.dataset.phone = 'native';
    $('phoneRole').close();
  }
  $('nativeCapture').hidden = !ownClip || Boolean(pending);
  const current = rows[selected];
  $('current').textContent = current ?
    [current.id, findAssay(current.analise)?.code || current.analise, current.stage,
      t('trial') + ' ' + current.trial, t('day') + ' ' + current.dia].join(' · ') : t('none');
  const selectedAnalysis = rows[selected]?.analise;
  if (selectedAnalysis !== lastSelectedAnalysis) {
    lastSelectedAnalysis = selectedAnalysis;
    $('hint').textContent = profile(selectedAnalysis)[1];
  }
  $('next').disabled = Boolean(job) || !rows.length || selected >= rows.length - 1;
  $('previousTrial').disabled = Boolean(job) || !rows.length || selected === 0;
  $('restartPlan').disabled = Boolean(job || pending) || !rows.length;
  for (const id of ['camera', 'devices', 'generate', 'import', 'source', 'mode']) $(id).disabled = Boolean(job);
  const origin = $('source');
  const options = Object.entries(clients).map(([key, value]) =>
    new Option(t(value) + (key === client ? ' (' + t('thisDevice') + ')' : ' · ' + key.slice(0, 4)), key));
  const selectedAvailable = clients[source];
  const optionKey = JSON.stringify([locale, clients, source]);
  if (origin.dataset.options !== optionKey) {
    origin.replaceChildren(...(!selectedAvailable ? [new Option(t('chooseCamera'), '')] : []), ...options);
    origin.value = selectedAvailable ? source : '';
    origin.dataset.options = optionKey;
  }
  $('recovery').hidden = !pending && !ownClip && !(job && !clients[job.source]);
  $('retry').hidden = $('download').hidden = !pending?.blob.size;
  $('retry').disabled = $('release').disabled = uploading;
  for (const input of $('fields').querySelectorAll('input')) {
    input.checked = state.fields.includes(input.value);
    input.disabled = Boolean(job);
  }
  renderInternet();
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  page = Math.min(page, pages - 1);
  $('backPage').disabled = page === 0;
  $('nextPage').disabled = page + 1 === pages;
  $('page').textContent = (page + 1) + ' / ' + pages;
  $('total').textContent = '(' + rows.length + ')';
  const slice = rows.slice(page * pageSize, (page + 1) * pageSize);
  const tableKey = JSON.stringify([locale, slice, page, selected, Boolean(job)]);
  if (tableKey === viewKey) return;
  viewKey = tableKey;
  $('rows').replaceChildren(...slice.map((row, offset) => {
    const index = page * pageSize + offset;
    const tr = element('tr');
    tr.classList.toggle('selected', index === selected);
    for (const key of keys) tr.append(element('td', row[key]));
    const videoCell = element('td', row.video || '—');
    if (row.videoFolder) videoCell.title = row.videoFolder;
    if (row.previousVideos?.length) {
      const history = element('details');
      history.className = 'take-history';
      history.append(element('summary', t('previousTakes') + ' (' + row.previousVideos.length + ')'));
      const files = element('ul');
      for (const name of row.previousVideos) files.append(element('li', name));
      history.append(files);
      videoCell.append(history);
    }
    tr.append(videoCell);
    const td = element('td');
    const button = element('button', index === selected ? t('selected') : t('select'));
    button.disabled = index === selected || Boolean(job);
    button.onclick = run(() => post('select', {index}));
    td.append(button);
    tr.append(td);
    return tr;
  }));
}

function heartbeat() {
  if (recorder?.state === 'recording' && recordedJob && state.job?.status === 'starting') {
    return post('started', {id: recordedJob.id, client});
  }
  const devices = stream ? Array.from($('devices').options, o => [o.value, o.textContent]) : [];
  return post('heartbeat', {client, label: phoneMode === 'native' ? 'phone' : cameraLabel,
    native: phoneMode === 'native', targetFps: frameRateTarget, warming: Boolean(stream && !cameraReady), ready: Boolean(stream) || phoneMode === 'native', devices,
    device: $('devices').value, actual: $('actual').textContent});
}

async function poll() {
  try {
    await heartbeat();
    connectionState = 'connected';
    render();
  } catch (error) {
    connectionState = token ? 'disconnected' : 'pair';
    render();
    if (!token) report(error.message);
  } finally {
    if (token) setTimeout(poll, 500);
  }
}

$('plan').onsubmit = run(createPlan);
$('animals').oninput = renderAnimalIds;
$('idPrefix').oninput = renderAnimalIds;
$('id-back').onclick = () => { idPage--; renderAnimalIds(); };
$('id-next').onclick = () => { idPage++; renderAnimalIds(); };
$('analysis').oninput = () => { $('hint').textContent = profile()[1]; };
$('stageCount').oninput = stageInputs;
$('camera').onclick = run(() => {
  if (!stream) return openCamera();
  closeCamera();
  return heartbeat();
});
$('devices').onchange = run(() => openCamera($('devices').value));
$('mode').onchange = run(() => post('capture', {mode: $('mode').value}));
$('source').onchange = run(() => post('source', {source: $('source').value}));
$('record').onclick = run(async () => {
  if (commandBusy) return;
  commandBusy = true;
  render();
  try { await post(state.job ? 'stop' : 'start', {locale, index: state.selected, revision: state.planRevision}); }
  finally { commandBusy = false; render(); }
});
$('openPairing').onclick = () => { $('phonePanel').open = true; };
function showTrials(open) {
  $('trialTable').hidden = !open;
  $('toggleTrials').setAttribute('aria-expanded', String(open));
}
$('toggleTrials').onclick = () => showTrials($('trialTable').hidden);
document.querySelector('nav a[href="#trial-queue"]').onclick = () => showTrials(true);

function moveTrial(offset) {
  const index = state.selected + offset;
  page = Math.floor(index / pageSize);
  return post('select', {index});
}
$('previousTrial').onclick = run(() => moveTrial(-1));
$('next').onclick = run(() => moveTrial(1));
$('restartPlan').onclick = run(async () => {
  const revision = state.planRevision;
  if (!confirm(t('confirmRestart'))) return;
  page = 0;
  await post('restart', {revision});
});
$('retry').onclick = sendVideo;
$('download').onclick = () => save(pending.blob, pending.blob.name || (pending.fileStem || 'Behaviour Record') + (pending.blob.type.startsWith('video/mp4') ? '.mp4' : '.webm'));
$('release').onclick = run(async () => {
  if (pending && !confirm(t('discard'))) return;
  await post('release', {id: pending?.id || state.job?.id, client});
  pending = undefined;
  render();
});
$('backPage').onclick = () => { page--; render(); };
$('nextPage').onclick = () => { page++; render(); };
$('import').onclick = () => $('file').click();
$('file').onchange = run(async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file || (state.rows.length && !confirm(t('replace')))) return;
  const extension = file.name.split('.').pop().toLowerCase();
  if (!['xlsx', 'csv', 'txt'].includes(extension)) throw Error(t('formats'));
  page = 0;
  await update('import/' + extension, 'POST', file);
});
for (const button of $('exportDialog').querySelectorAll('[data-export], [data-profile]')) {
  button.onclick = async () => {
    const format = button.dataset.profile || button.dataset.export;
    button.disabled = true;
    $('exportNotice').textContent = t('preparingFile');
    try {
      const response = await request('export/' + format);
      const name = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1];
      save(await response.blob(), name || 'trials.' + format);
      $('exportDialog').close();
    } catch (error) {
      $('exportNotice').textContent = error.message;
    } finally { button.disabled = false; }
  };
}
for (const key of keys) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = key;
  input.onchange = run(() => post('fields', {
    fields: [...$('fields').querySelectorAll('input:checked')].map(box => box.value)
  }));
  const wrapper = element('label');
  const caption = element('span');
  caption.dataset.i18n = fieldKeys[key];
  wrapper.append(input, caption);
  $('fields').append(wrapper);
}
addEventListener('beforeunload', event => {
  if (recorder || pending) event.preventDefault();
});
const languageFlags = {en:'us', 'pt-BR':'br', 'pt-PT':'pt', es:'es', fr:'fr', de:'de', it:'it', nl:'nl', 'zh-Hans':'cn', ja:'jp', ko:'kr',
  hi:'in', ar:'sa', ru:'ru', bn:'bd', vi:'vn'};
for (const option of $('locale').options) {
  const choice = element('button');
  choice.type = 'button';
  choice.lang = choice.value = option.value;
  choice.dir = option.value === 'ar' ? 'rtl' : 'ltr';
  const flag = element('img');
  flag.className = 'flag';
  flag.alt = '';
  flag.src = '/flags/' + languageFlags[option.value] + '.svg';
  choice.append(flag, element('span', option.textContent));
  choice.onclick = () => {
    $('locale').value = option.value;
    $('locale').dispatchEvent(new Event('change'));
    $('languageDialog').close();
  };
  $('languageChoices').append(choice);
}
$('languageButton').onclick = () => {
  $('languageDialog').showModal();
  $('languageChoices').querySelector('[aria-pressed="true"]').focus();
};
$('languageClose').onclick = () => $('languageDialog').close();

function applyLanguage() {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  $('locale').value = locale;
  $('languageName').textContent = $('locale').selectedOptions[0].textContent;
  $('languageFlag').src = '/flags/' + languageFlags[locale] + '.svg';
  for (const choice of $('languageChoices').children) choice.setAttribute('aria-pressed', String(choice.value === locale));
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(node => node.setAttribute('aria-label', t(node.dataset.i18nAria)));
  document.querySelectorAll('[data-i18n-value]').forEach(node => { node.value = t(node.dataset.i18nValue); });
  [...$('stages').children].forEach((row, index) => {
    row.children[0].firstChild.textContent = t('stage') + ' ' + (index + 1);
    row.children[1].firstChild.textContent = t('day');
  });
  $('hint').textContent = profile(state.rows[state.selected]?.analise)[1];
  updateSelectionLabel();
  renderAnimalIds();
  render();
}

$('locale').onchange = () => {
  const previous = locale;
  locale = $('locale').value;
  localStorage.locale = locale;
  [...$('stages').children].forEach((row, index) => {
    const input = row.querySelector('input');
    const oldDefault = index === 0 ? translations[previous].acquisition : translations[previous].stage + ' ' + (index + 1);
    if (input.value === oldDefault) input.value = defaultStage(index);
  });
  report();
  applyLanguage();
};

function applyTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = value;
  $('theme').value = value;
}

$('theme').onchange = () => {
  localStorage.theme = $('theme').value;
  applyTheme(localStorage.theme);
};

applyTheme(localStorage.theme);
initializeTutorial();
initializeStudy();
initializeCapture();
initializeLibrary();
stageInputs();
applyLanguage();
render();
poll();
