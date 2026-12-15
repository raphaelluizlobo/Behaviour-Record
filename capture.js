const captureRanges = {
  gain: [0, 12, 0, ' dB'], brightness: [50, 150, 100, '%'], contrast: [50, 150, 100, '%'],
  saturation: [0, 200, 100, '%'], sharpness: [0, 5, 0, ''], zoom: [100, 400, 100, '%'],
  left: [0, 90, 0, '%'], right: [0, 90, 0, '%'], top: [0, 90, 0, '%'], bottom: [0, 90, 0, '%'],
};
const defaultCapture = Object.fromEntries(Object.entries(captureRanges).map(([key, range]) => [key, range[2]]));
const cropEdges = ['left', 'right', 'top', 'bottom'];
const phoneDevice = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && navigator.platform === 'MacIntel') ||
  !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
let phoneMode = '';
let appliedMode = 'auto';
let appliedLens = '';
let appliedDraft = {};
const thumbnail = document.createElement('canvas');
let previewURL = '';
let previewSource = '';

const liveEdits = new Map();
let queuedEffects = {};
let effectTimer;
let effectRequest = false;

function previewSettings() {
  return {...defaultCapture, ...state.capture, ...Object.fromEntries(liveEdits)};
}

async function flushEffects() {
  if (effectRequest || !Object.keys(queuedEffects).length) return;
  effectRequest = true;
  const patch = queuedEffects;
  queuedEffects = {};
  try { await post('capture', patch); }
  catch (error) { report(error.message); }
  finally {
    for (const key of Object.keys(patch)) {
      if (!(key in queuedEffects)) liveEdits.delete(key);
    }
    effectRequest = false;
    render();
    if (Object.keys(queuedEffects).length) flushEffects();
  }
}

function editEffect(key, value, commit) {
  liveEdits.set(key, value);
  if (!state.job) $('record').disabled = true;
  queuedEffects[key] = value;
  if (stream && !state.job) draw();
  updateSharpness(previewSettings().sharpness);
  if (commit) {
    clearTimeout(effectTimer);
    effectTimer = undefined;
    flushEffects();
  } else if (!effectTimer) {
    effectTimer = setTimeout(() => { effectTimer = undefined; flushEffects(); }, 120);
  }
}

function updateSharpness(level) {
  const kernel = $('sharpKernel');
  if (kernel.dataset.level === String(level)) return;
  kernel.dataset.level = level;
  const k = level * .14;
  kernel.setAttribute('kernelMatrix', [0,-k,0,-k,1+4*k,-k,0,-k,0].join(' '));
  for (const monitor of [canvas, $('remotePreview')]) monitor.style.filter = level ? 'url(#previewSharp)' : '';
}

async function sendThumbnail(source, width, height, endpoint) {
  const scale = Math.min(1, 480 / Math.max(width, height));
  thumbnail.width = Math.max(1, Math.round(width * scale));
  thumbnail.height = Math.max(1, Math.round(height * scale));
  thumbnail.getContext('2d').drawImage(source, 0, 0, thumbnail.width, thumbnail.height);
  const frame = await new Promise(resolve => thumbnail.toBlob(resolve, 'image/jpeg', .65));
  if (frame) await request(endpoint, 'POST', frame, {'X-Client': client});
}

async function refreshMonitor() {
  const remote = state.source && state.source !== client && state.clients[state.source] && phoneMode !== 'camera';
  const img = $('remotePreview');
  try {
    if (remote) {
      if (previewSource !== state.source) img.hidden = true;
      previewSource = state.source;
      const response = await request('preview');
      if (response.status === 200 && previewSource === state.source) {
        const url = URL.createObjectURL(await response.blob());
        img.src = url;
        img.hidden = false;
        if (previewURL) URL.revokeObjectURL(previewURL);
        previewURL = url;
      } else img.hidden = true;
      if ($('cropEditor').open) {
        const framing = await request('framing');
        if (framing.status === 200) {
          const frame = await createImageBitmap(await framing.blob());
          if ($('cropEditor').open && remote) paintCropFrame(frame, frame.width, frame.height);
          frame.close();
        }
      }
      canvas.hidden = true;
      $('placeholder').hidden = !img.hidden;
    } else {
      img.hidden = true;
      previewSource = '';
      canvas.hidden = !stream;
      $('placeholder').hidden = Boolean(stream);
      if (stream && state.source === client && state.previewRequested && canvas.width && canvas.height) {
        await sendThumbnail(canvas, canvas.width, canvas.height, 'preview');
      }
      if (stream && state.source === client && state.framingRequested && video.videoWidth) {
        await sendThumbnail(video, video.videoWidth, video.videoHeight, 'framing');
      }
    }
  } catch { img.hidden = true; }
  finally { setTimeout(refreshMonitor, 500); }
}

function paintSource(settings) {
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return;
  const regionW = w * (1 - (settings.left + settings.right) / 100);
  const regionH = h * (1 - (settings.top + settings.bottom) / 100);
  const sw = regionW * 100 / settings.zoom, sh = regionH * 100 / settings.zoom;
  const width = Math.max(2, Math.floor(regionW / 2) * 2), height = Math.max(2, Math.floor(regionH / 2) * 2);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const brightness = settings.brightness / 100 * Math.pow(10, settings.gain / 20);
  ctx.save();
  if (brightness !== 1 || settings.contrast !== 100 || settings.saturation !== 100) {
    ctx.filter = 'brightness(' + brightness + ') contrast(' + settings.contrast + '%) saturate(' + settings.saturation + '%)';
  }
  ctx.drawImage(video, w * settings.left / 100 + (regionW - sw) / 2,
    h * settings.top / 100 + (regionH - sh) / 2, sw, sh, 0, 0, width, height);
  ctx.restore();
}

function renderCapture() {
  const cfg = previewSettings();
  updateSharpness(cfg.sharpness);
  const locked = Boolean(state.job);
  document.querySelector('[aria-controls="cropEditor"]').disabled = locked;
  if (locked && $('cropEditor').open) $('cropEditor').close();
  const device = state.sourceDevice || {};
  const remote = state.source && state.source !== client && state.clients[state.source];
  $('remoteActual').textContent = remote && device.actual || '';
  $('remoteLensLabel').hidden = !remote || (device.devices?.length || 0) < 2;
  const options = JSON.stringify(device.devices || []);
  if (remote && $('remoteLens').dataset.options !== options) {
    $('remoteLens').replaceChildren(...device.devices.map(([id, label]) => new Option(label, id)));
    $('remoteLens').dataset.options = options;
  }
  $('remoteLens').value = device.device || '';
  $('remoteLens').disabled = locked;
  showDraft(state.draft || {});
  const mode = cfg.mode || 'auto';
  $('mode').value = mode;
  const lens = state.source === client && device.lensRequest;
  const switchLens = lens && lens.id !== appliedLens;
  if ((appliedMode !== mode || switchLens) && !locked && !cameraBusy) {
    appliedMode = mode;
    if (switchLens) appliedLens = lens.id;
    if (stream) openCamera(switchLens ? lens.device : $('devices').value).catch(error => report(error.message));
  }
  for (const [key, limits] of Object.entries(captureRanges)) {
    const input = $('cap-' + key);
    if (!input) return;
    if (!($('cropEditor').open && cropEdges.includes(key))) input.value = cfg[key];
    input.disabled = locked;
    $('cap-value-' + key).textContent = input.value + limits[3];
  }
  $('outputFormat').value = cfg.format === 'webm' ? 'WebM' : cfg.format && cfg.format !== 'auto' ? cfg.format.toUpperCase() : 'auto';
  $('sound').checked = Boolean(cfg.sound);
  $('outputFormat').disabled = $('sound').disabled = locked;
  $('folderPath').textContent = state.videoFolder || '';
  $('pickFolder').hidden = $('openFolder').hidden = phoneDevice;
  $('pickFolder').disabled = locked;
  $('switchRole').disabled = locked;
  const current = state.rows[state.selected];
  const seconds = state.job?.startedAt ? (state.job.stoppedAt || state.now) - state.job.startedAt : state.job ? 0 : current?.duration || 0;
  const elapsed = Math.max(0, Math.floor(seconds));
  $('elapsed').textContent = state.job?.native ? '—' : [Math.floor(elapsed / 60), elapsed % 60].map(v => String(v).padStart(2, '0')).join(':');
}

function planValues() {
  return {
    ...Object.fromEntries(['analysis', 'animals', 'stageCount', 'trials', 'idPrefix'].map(key => [key, $(key).value])),
    stages: [...$('stages').children].map(row => [...row.querySelectorAll('input')].map(i => i.value)),
    ids: Object.fromEntries(editedIds)
  };
}

function showDraft(draft) {
  if (draft === appliedDraft) return;
  const changed = key => key in draft && JSON.stringify(draft[key]) !== JSON.stringify(appliedDraft[key]);
  for (const key of ['animals', 'trials', 'stageCount', 'idPrefix', 'analysis']) {
    if (changed(key)) $(key).value = draft[key];
  }
  if (changed('analysis')) {
    updateSelectionLabel();
    $('hint').textContent = profile()[1];
  }
  if (changed('stageCount') || changed('stages')) {
    stageInputs();
    [...$('stages').children].forEach((row, index) => {
      if (draft.stages?.[index]) [...row.querySelectorAll('input')].forEach((el, j) => {
        el.value = draft.stages[index][j];
      });
    });
  }
  if (changed('ids')) {
    editedIds.clear();
    for (const [index, value] of Object.entries(draft.ids)) editedIds.set(Number(index), value);
  }
  if (changed('ids') || changed('animals') || changed('idPrefix')) renderAnimalIds();
  appliedDraft = draft;
}

function shareDraft(keys) {
  const values = planValues();
  const patch = Object.fromEntries(keys.map(key => [key, values[key]]));
  return post('draft', {patch});
}

function initializeCapture() {
  $('remoteLens').onchange = run(() => post('lens', {source: state.source, device: $('remoteLens').value}));
  setTimeout(refreshMonitor, 500);
  $('plan').addEventListener('change', run(event => {
    if (event.target.closest('#animal-id-list')) return shareDraft(['ids']);
    if (event.target.closest('#stages')) return shareDraft(['stages']);
    const key = event.target.id;
    if (key === 'stageCount') return shareDraft([key, 'stages']);
    if (['analysis', 'animals', 'idPrefix', 'trials'].includes(key)) return shareDraft([key]);
  }));
  for (const [key, [min, max, initial, unit]] of Object.entries(captureRanges)) {
    const label = element('label');
    const name = element('span');
    name.dataset.i18n = key;
    const value = element('output', initial + unit);
    value.id = 'cap-value-' + key;
    const input = element('input');
    input.id = 'cap-' + key;
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.value = initial;
    input.oninput = () => {
      value.textContent = input.value + unit;
      if (cropEdges.includes(key)) editCropMargin(key, Number(input.value));
      else editEffect(key, Number(input.value), false);
    };
    if (!cropEdges.includes(key)) input.onchange = () => editEffect(key, Number(input.value), true);
    label.append(name, value, input);
    $(cropEdges.includes(key) ? 'crop' : 'effects').append(label);
  }
  initializeFraming();
  for (const button of document.querySelectorAll('.tool-strip [aria-expanded]')) {
    button.onclick = () => {
      const expand = button.getAttribute('aria-expanded') !== 'true';
      for (const tool of document.querySelectorAll('.tool-strip [aria-expanded]')) {
        const active = tool === button && expand;
        tool.setAttribute('aria-expanded', String(active));
        $(tool.getAttribute('aria-controls')).hidden = !active;
      }
    };
  }
  $('outputFormat').onchange = run(async () => {
    try { await post('capture', {format: $('outputFormat').value.toLowerCase()}); }
    finally { renderCapture(); }
  });
  $('sound').onchange = run(() => post('capture', {sound: $('sound').checked}));
  $('openFolder').onclick = run(() => post('open-folder'));
  $('pickFolder').onclick = run(() => post('folder'));
  $('exportMenu').onclick = () => {
    $('exportNotice').textContent = '';
    $('exportDialog').showModal();
  };
  if (!phoneDevice) return;
  document.body.dataset.phone = 'choosing';
  $('switchRole').hidden = false;
  const dialog = $('phoneRole');
  dialog.oncancel = event => event.preventDefault();
  $('switchRole').onclick = () => { if (!state.job) dialog.showModal(); };
  $('phoneAsControl').onclick = run(async () => {
    if (phoneMode === 'camera') closeCamera();
    phoneMode = document.body.dataset.phone = 'control';
    dialog.close();
    await heartbeat();
  });
  $('phoneAsCamera').onclick = async () => {
    $('phoneAsCamera').disabled = true;
    try {
      if (state.job) throw Error(t('busy'));
      const live = Boolean(navigator.mediaDevices?.getUserMedia);
      if (live && !stream) await openCamera();
      phoneMode = live ? 'camera' : 'native';
      await heartbeat();
      await post('source', {source: client});
      document.body.dataset.phone = phoneMode;
      $('roleMessage').textContent = '';
      dialog.close();
    } catch (error) { phoneMode = ''; $('roleMessage').textContent = error.message; }
    finally { $('phoneAsCamera').disabled = false; }
  };
  if (!navigator.mediaDevices?.getUserMedia) {
    $('roleMessage').textContent = t('nativeHelp');
  }
  let pickerJob;
  $('openPhoneCamera').onclick = () => {
    if (!state.job?.native || state.job.source !== client || pending) return;
    pickerJob = state.job;
    $('phoneClip').value = '';
    $('phoneClip').click();
  };
  $('phoneClip').onchange = async () => {
    const file = $('phoneClip').files[0];
    if (!file || !pickerJob) return;
    pending = {id: pickerJob.id, fileStem: pickerJob.fileStem, blob: file, durationMs: 0};
    pickerJob = null;
    await sendVideo();
  };
  dialog.showModal();
}
