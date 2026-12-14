/* Coordinates are percentages of the original camera frame, before digital zoom. */
let cropDraft;
let cropDrag;
let cropAnimation;

function paintCropFrame(source, width, height) {
  if (!width || !height) return;
  const frame = $('cropFrame');
  const scale = Math.min(1, 800 / width, 540 / height);
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (frame.width !== w || frame.height !== h) {
    frame.width = w;
    frame.height = h;
  }
  frame.getContext('2d').drawImage(source, 0, 0, w, h);
}

function renderCropBox() {
  const b = $('cropBox');
  for (const key of cropEdges) {
    b.style[key] = cropDraft[key] + '%';
    $('cap-' + key).value = cropDraft[key];
    $('cap-value-' + key).textContent = cropDraft[key] + '%';
  }
}

const limitCrop = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));
const oppositeEdge = {left: 'right', right: 'left', top: 'bottom', bottom: 'top'};

function editCropMargin(key, value) {
  cropDraft[key] = limitCrop(value, 0, Math.min(90, 95 - cropDraft[oppositeEdge[key]]));
  renderCropBox();
}

function cropPoint(event) {
  const rect = $('cropStage').getBoundingClientRect();
  return [100 * (event.clientX - rect.left) / rect.width, 100 * (event.clientY - rect.top) / rect.height];
}

function initializeFraming() {
  const dialog = $('cropEditor'), stage = $('cropStage');
  document.querySelector('[aria-controls="cropEditor"]').onclick = () => {
    cropDraft = Object.fromEntries(cropEdges.map(key => [key, previewSettings()[key]]));
    const frame = $('cropFrame');
    frame.width = 640;
    frame.height = 360;
    dialog.showModal();
    renderCropBox();
    const refresh = () => {
      if (stream && (!state.source || state.source === client)) paintCropFrame(video, video.videoWidth, video.videoHeight);
      cropAnimation = requestAnimationFrame(refresh);
    };
    refresh();
  };
  dialog.onclose = () => { cancelAnimationFrame(cropAnimation); cropDrag = null; renderCapture(); };
  $('cropClose').onclick = () => dialog.close();
  $('cropReset').onclick = () => { cropDraft = {left: 0, right: 0, top: 0, bottom: 0}; renderCropBox(); };
  $('cropApply').onclick = async () => {
    $('cropApply').disabled = true;
    try { await post('capture', {...cropDraft}); dialog.close(); }
    catch (error) { dialog.close(); report(error.message); }
    finally { $('cropApply').disabled = false; }
  };
  stage.onpointerdown = event => {
    if (cropDrag || event.button !== 0) return;
    const [x, y] = cropPoint(event);
    const cropped = cropEdges.some(edge => cropDraft[edge] > 0);
    const mode = event.target.dataset.corner || (cropped && event.target.closest('#cropBox') ? 'move' : 'draw');
    cropDrag = {x, y, start: {...cropDraft}, mode, pointer: event.pointerId};
    stage.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  stage.onpointermove = event => {
    if (!cropDrag || cropDrag.pointer !== event.pointerId) return;
    const [x, y] = cropPoint(event);
    const {start, mode} = cropDrag;
    const dx = x - cropDrag.x, dy = y - cropDrag.y;
    if (mode === 'move') {
      const mx = limitCrop(dx, Math.max(-start.left, start.right - 90), Math.min(start.right, 90 - start.left));
      const my = limitCrop(dy, Math.max(-start.top, start.bottom - 90), Math.min(start.bottom, 90 - start.top));
      cropDraft = {left: start.left + mx, right: start.right - mx, top: start.top + my, bottom: start.bottom - my};
    } else if (mode === 'draw') {
      cropDraft.left = limitCrop(Math.min(x, cropDrag.x), 0, 90);
      cropDraft.right = limitCrop(100 - Math.max(x, cropDrag.x), 0, Math.min(90, 95 - cropDraft.left));
      cropDraft.top = limitCrop(Math.min(y, cropDrag.y), 0, 90);
      cropDraft.bottom = limitCrop(100 - Math.max(y, cropDrag.y), 0, Math.min(90, 95 - cropDraft.top));
    } else {
      const horizontal = mode.endsWith('w') ? 'left' : 'right';
      const vertical = mode.startsWith('n') ? 'top' : 'bottom';
      cropDraft[horizontal] = limitCrop(start[horizontal] + (horizontal === 'left' ? dx : -dx), 0, Math.min(90, 95 - start[oppositeEdge[horizontal]]));
      cropDraft[vertical] = limitCrop(start[vertical] + (vertical === 'top' ? dy : -dy), 0, Math.min(90, 95 - start[oppositeEdge[vertical]]));
    }
    renderCropBox();
  };
  stage.onlostpointercapture = () => { cropDrag = null; };
}
