// Each mode uses the same controls as the recorder. Demo cards also work when a
// control is unavailable (for example, before the first recording).
const tourSteps = {
  plan:     ['plan', 'tourPlan', '#pickAnalysis'],
  folder:   ['videoFolder', 'tourFolder', '#pickFolder'],
  camera:   ['source', 'tourCamera', '#camera, #source'],
  phone:    ['phoneConnect', 'tourPhone', '#openPairing, #phonePanel > summary'],
  framing:  ['captureSettings', 'tourFraming', '.tool-strip'],
  record:   ['start', 'tourRecord', '#record'],
  trials:   ['trials', 'tourTrials', '#toggleTrials'],
  export:   ['export', 'tourExport', '#exportMenu'],
  criteria: ['arriveItem3', 'tourCriteria', '#studyPlan'],
  units:    ['arUnit', 'tourUnits', '#studyPlan'],
  outcomes: ['arOutcome', 'tourOutcomes', '#studyPlan'],
  mark:     ['arMark', 'tourMark', '#markMoment'],
  review:   ['arMoments', 'tourReview', '#studyReview'],
  decision: ['arOutcomeReview', 'tourDecision', '#studyReview'],
  report:   ['arReport', 'tourReport', '#studyExport']
};
const tourRoutes = {
  simple: ['plan','folder','camera','phone','framing','record','trials','export'],
  arrive: ['plan','criteria','units','outcomes','camera','record','mark','review','decision','report']
};

// These are small, read-only illustrations of the workflow, independent of live study data.
const tourScenes = {
  plan: '<div class="demo-choice"><b>MWM</b><span>▾</span></div><div class="demo-pair"><code>ID0001</code><i class="demo-chip active" data-label="generate"></i></div>',
  folder: '<div class="demo-pair"><i class="demo-folder"></i><b data-label="videoFolder"></b></div><div class="demo-chip active" data-label="chooseFolder"></div>',
  camera: '<div class="demo-monitor"><i class="demo-brackets"></i></div><div class="demo-pair"><span data-label="source"></span><i class="demo-chip active" data-label="computer"></i></div>',
  phone: '<div class="demo-link"><div class="demo-pc"><i class="demo-code"></i></div><span>···</span><div class="demo-phone"><i class="demo-code"></i></div></div><b data-label="phoneConnect"></b>',
  framing: '<div class="demo-monitor"><i class="demo-crop"></i></div><div class="demo-pair"><b data-label="brightness"></b><i class="demo-slider"></i></div>',
  record: '<div class="demo-pair"><code>ID0001</code><i class="demo-lamp"></i><code>00:12</code></div><div class="demo-chip recording" data-label="stop"></div>',
  trials: '<div class="demo-row"><code>ID0001</code><b>01</b><span>✓</span></div><div class="demo-row active"><code>ID0001</code><b>02</b><span>›</span></div>',
  export: '<b data-label="export"></b><div class="demo-pair"><i class="demo-chip active">XLSX</i><code>CSV</code><code>TXT</code></div>',
  criteria: '<div class="demo-pair"><code>03</code><b data-label="arriveItem3"></b></div><i class="demo-lines"></i><i class="demo-chip active" data-label="arSave"></i>',
  units: '<div class="demo-row"><b data-label="id"></b><b data-label="arGroup"></b><b data-label="arUnit"></b></div><div class="demo-row active"><code>ID0001</code><code>A</code><code>U01</code></div>',
  outcomes: '<b data-label="arOutcome"></b><div class="demo-measures"><span>01</span><i></i><span>02</span><i></i></div>',
  mark: '<div class="demo-pair"><i class="demo-lamp"></i><code>00:42</code><i class="demo-pin"></i></div><i class="demo-chip active" data-label="arMark"></i>',
  review: '<div class="demo-monitor"><i class="demo-play"></i></div><div class="demo-pair"><i class="demo-timeline"></i><code>00:42</code></div>',
  decision: '<b data-label="arDecision"></b><div class="demo-choice active"><span data-label="arIncluded"></span><span>✓</span></div>',
  report: '<div class="demo-pair"><i class="demo-sheet"></i><b data-label="arReport"></b></div><i class="demo-chip active">XLSX ↓</i>'
};
let tourOpener, tourMode, tourIndex = 0, tourScroll, tourTarget, tourFrame = 0;

function visibleTourTarget() {
  const step = tourSteps[tourRoutes[tourMode][tourIndex]];
  for (const selector of step[2].split(', ')) {
    const node = document.querySelector(selector);
    if (node && node.getClientRects().length) return node;
  }
  return null;
}

function placeTutorial() {
  tourFrame = 0;
  const dialog = $('tutorial');
  if (!dialog.open) return;
  const width = dialog.clientWidth, height = dialog.clientHeight;
  const card = $('tourCard'), spot = $('tourFocus');
  const w = card.offsetWidth, h = card.offsetHeight;
  const pad = 10, gap = 16;
  const clamp = (v,low,high) => Math.max(low, Math.min(v,high));
  let x = (width-w)/2, y = (height-h)/2;
  const rect = tourTarget?.getBoundingClientRect();
  const seen = rect && rect.width && rect.height && rect.top < height && rect.bottom > 0 && rect.left < width && rect.right > 0;
  spot.hidden = !seen;
  dialog.classList.toggle('tour-unanchored', !seen);
  if (seen) {
    const left = Math.max(2,rect.left-5), right = Math.min(width-2,rect.right+5);
    const top = Math.max(2,rect.top-5), bottom = Math.min(height-2,rect.bottom+5);
    Object.assign(spot.style,{left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
    const fitsRight = right+gap+w+pad <= width, fitsLeft = left-gap-w >= pad;
    if (fitsRight || fitsLeft) {
      x = fitsLeft && (!fitsRight || document.dir==='rtl') ? left-gap-w : right+gap;
      y = (top+bottom-h)/2;
    } else {
      x = (left+right-w)/2;
      y = bottom+gap+h+pad <= height || top < height-bottom ? bottom+gap : top-gap-h;
    }
  }
  card.style.left = clamp(x,pad,width-w-pad)+'px';
  card.style.top = clamp(y,pad,height-h-pad)+'px';
}

function queueTutorialLayout() {
  if (!tourFrame && $('tutorial').open) tourFrame=requestAnimationFrame(placeTutorial);
}

function showTutorialStep(index) {
  const route = tourRoutes[tourMode];
  tourIndex = index;
  const id = route[index], [title,body] = tourSteps[id];
  const next = $('tourNext');
  $('tourMode').textContent = tourMode === 'arrive' ? 'ARRIVE 2.0' : t('arSimple');
  const number = new Intl.NumberFormat(locale);
  $('tourCount').textContent = number.format(index+1)+' / '+number.format(route.length);
  $('tourProgress').max = route.length;
  $('tourProgress').value = index+1;
  $('tourHeading').textContent = t(title);
  $('tourBody').textContent = t(body);
  if (index === 0 && document.activeElement === $('tourBack')) next.focus({preventScroll:true});
  $('tourBack').disabled = index===0;
  next.textContent = t(index+1 === route.length ? 'tourFinish' : 'tourNext');
  const example = element('div');
  example.className = 'tour-example';
  example.innerHTML = tourScenes[id];
  for (const label of example.querySelectorAll('[data-label]')) label.textContent = t(label.dataset.label);
  $('tourArt').replaceChildren(example);
  $('tourCard').querySelector('.tour-page').scrollTop = 0;
  tourTarget = visibleTourTarget();
  if (tourTarget) {
    const rect = tourTarget.getBoundingClientRect();
    const height = $('tutorial').clientHeight;
    const wide = $('tutorial').clientWidth >= 800;
    const inset = wide ? (height-rect.height)/2 : Math.max(18,(height-$('tourCard').offsetHeight-rect.height)/2);
    window.scrollBy({top:rect.top-inset, behavior:'instant'});
  }
  placeTutorial();
}

function closeTutorial() {
  const dialog = $('tutorial');
  if (!dialog.open) return;
  dialog.close();
  cancelAnimationFrame(tourFrame);
  tourFrame = 0;
  tourTarget = null;
  const opener = tourOpener?.getClientRects().length ? tourOpener : $('howToUse');
  opener.focus({preventScroll:true});
  window.scrollTo({left:tourScroll.x, top:tourScroll.y, behavior:'instant'});
}

function syncTutorial() {
  const dialog = $('tutorial');
  $('howToUse').disabled = !state.sequence;
  if (!dialog.open) return;
  if (tourMode !== (state.guided ? 'arrive' : 'simple')) closeTutorial();
  else if (tourTarget !== visibleTourTarget()) showTutorialStep(tourIndex);
}

function initializeTutorial() {
  const dialog = $('tutorial');
  const openTour = event => {
    tourOpener = event.currentTarget;
    tourMode = state.guided ? 'arrive' : 'simple';
    tourScroll = {x:window.scrollX,y:window.scrollY};
    dialog.showModal();
    showTutorialStep(0);
    $('tourNext').focus({preventScroll:true});
  };
  $('howToUse').onclick = $('aboutTutorial').onclick = openTour;
  $('tourSkip').onclick = closeTutorial;
  $('tourBack').onclick = () => { if (tourIndex>0) showTutorialStep(tourIndex-1); };
  $('tourNext').onclick = () => {
    if (tourIndex+1 === tourRoutes[tourMode].length) closeTutorial();
    else showTutorialStep(tourIndex+1);
  };
  dialog.oncancel = event => { event.preventDefault(); closeTutorial(); };
  dialog.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const forward = (event.key === 'ArrowRight') !== (document.dir === 'rtl');
    const index = tourIndex + (forward ? 1 : -1);
    if (index >= 0 && index < tourRoutes[tourMode].length) showTutorialStep(index);
  };
  window.addEventListener('scroll', queueTutorialLayout, {passive:true});
  window.addEventListener('resize', queueTutorialLayout);
  new ResizeObserver(queueTutorialLayout).observe($('tourCard'));
}
