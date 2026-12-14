// The main recording controls share their authenticated session and polling with this view.
const arriveLinks = ['study-design/1a','sample-size/2a','inclusion-and-exclusion-criteria/3a','randomisation/4a','blindingmasking/5','outcome-measures/6a','statistical-methods/7a','experimental-animals/8a','experimental-procedures/9a','results/10a','abstract/11','background/12a','objectives/13','ethical-statement/14','housing-and-husbandry/15','animal-care-and-monitoring/16a','interpretation-scientific-implications/17a','generalisability-translation/18','protocol-registration/19','data-access/20','declaration-interests/21a'];
let studyData, studyPanel, studyBaseline, decisionBaseline, noteBaseline, activeMark, reviewSequence = 0;
let studyPending = false, marking = false, receiptTake = '';
const dirtyEditors = new Set();

function studyTime(seconds) {
  const value = Math.floor(Math.max(0, seconds || 0));
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2,'0');
}

function studyAction(fn) {
  return async () => {
    if (studyPending || !$('studyDraftHint').hidden) return;
    studyPending = true;
    const inputs = $('studyInputs'), previousFocus = document.activeElement;
    inputs.disabled = true;
    $('studyNotice').textContent = '';
    try { await fn(); }
    catch (error) { $('studyNotice').textContent = error.message; }
    finally {
      inputs.disabled = false;
      studyPending = false;
      if ($('studyDialog').open && document.activeElement === document.body && inputs.contains(previousFocus)) {
        previousFocus.focus({preventScroll:true});
      }
    }
  };
}

function renderStudy() {
  const on = Boolean(state.guided);
  $('studyMode').value = on ? 'arrive' : 'simple';
  $('studyMode').disabled = !state.sequence || Boolean(state.job) || studyPending;
  $('studyStrip').hidden = !on;
  if (!on && !$('studyAbout').hidden) toggleStudyAbout(false);
  $('studyReview').disabled = Boolean(state.job) || !state.rows.length;
  $('studyPlan').disabled = Boolean(state.job);
  $('momentTools').hidden = !on || state.job?.status !== 'recording';
  $('markMoment').disabled = marking || $('momentTools').hidden;
  if (receiptTake !== state.job?.id) $('momentReceipt').textContent = '';
  const unavailable = !on || state.studyId !== studyData?.id || state.job && studyPanel !== 'reports';
  if ($('studyDialog').open && unavailable && !studyPending && $('studyDraftHint').hidden) {
    if (dirtyEditors.size) setDraftReadOnly(true);
    else $('studyDialog').close();
  }
}

function setOptions(select, pairs, selected) {
  select.replaceChildren(...pairs.map(([value, name]) => new Option(name, value)));
  if (pairs.some(([value]) => String(value) === String(selected))) select.value = selected;
  select.dataset.previous = select.value;
}

function groupFields() {
  const key = $('studyAnimal').value;
  studyBaseline = Object.hasOwn(studyData.animals, key) ? studyData.animals[key] : null;
  $('studyGroup').value = studyBaseline?.group || '';
  $('studyUnit').value = studyBaseline?.unit || key;
  $('studySave').disabled = !key;
}

function loadItem() {
  const key = $('studyItem').value;
  $('studyItemFields').hidden = key === 'animals' || key === 'outcomes';
  $('studyAssignment').hidden = key !== 'animals';
  $('studyOutcomes').hidden = key !== 'outcomes';
  $('studySave').disabled = false;
  if (key === 'animals') {
    const ids = [...new Set(state.rows.map(row => row.id))];
    setOptions($('studyAnimal'), ids.map(id => [id,id]), $('studyAnimal').value);
    groupFields();
    if (!ids.length) $('studyNotice').textContent = t('planRequired');
  } else if (key === 'outcomes') {
    studyBaseline = studyData.outcomes;
    $('studyMeasures').value = studyBaseline.join('\n');
  } else {
    studyBaseline = studyData.items[key] ?? null;
    $('studyText').value = studyBaseline || '';
    const hint = {1:'arDesignHint',3:'arCriteriaHint',5:'arBlindHint',6:'arMeasureHint'}[key];
    $('studyHint').textContent = hint ? t(hint) : '';
    $('studyHint').hidden = !hint;
    $('studyGuide').href = 'https://arriveguidelines.org/arrive-guidelines/' + arriveLinks[Number(key)-1] + '/explanation';
  }
}

async function editStudy(section, key, value, expected, extra = {}) {
  await post('study-edit', {study:studyData.id, section, key, value, expected, ...extra});
  const fresh = await (await request('study')).json();
  if (fresh.id !== studyData.id) throw Error(t('planChanged'));
  studyData = fresh;
  dirtyEditors.delete(section === 'marks' ? 'note' : section === 'decisions' ? 'decision' : 'plan');
  $('studyNotice').textContent = t('arSaved');
}

function loadDecision() {
  const index = Number($('reviewRow').value), outcome = $('reviewOutcome').value;
  const d = studyData.decisions[index+'/'+outcome] || null;
  decisionBaseline = d;
  const current = d?.take === $('reviewTake').value;
  $('reviewStatus').value = current ? d.status : 'pending';
  $('reviewReason').value = current ? d.reason : '';
  $('reviewerName').value = current ? d.reviewer || '' : '';
  updateReasonRequirement();
}

function updateReasonRequirement() {
  const required = ['excluded','missing'].includes($('reviewStatus').value);
  const reason = $('reviewReason');
  reason.required = required;
  $('reviewReasonHint').hidden = !required;
  reason.setCustomValidity(required && !reason.value.trim() ? t('arReasonNeeded') : '');
}

function selectMark(key) {
  activeMark = key || '';
  const m = studyData.marks[activeMark];
  noteBaseline = m || null;
  $('momentEditor').hidden = $('momentSave').hidden = !m;
  $('momentNote').value = m?.note || '';
  for (const button of $('momentList').children) button.setAttribute('aria-pressed', String(button.value === key));
}

function showMarks(preferred) {
  const take = $('reviewTake').value;
  const marks = Object.entries(studyData.marks).filter(([,m]) => m.take === take).sort((a,b) => a[1].seconds-b[1].seconds);
  $('momentBlock').hidden = !marks.length;
  $('momentList').replaceChildren(...marks.map(([key,m]) => {
    const button = element('button', '▶ ' + studyTime(m.seconds));
    button.value = key;
    button.title = m.note || t('arMark');
    button.onclick = () => {
      if (key !== activeMark && !acceptDiscard('note')) return;
      if (key !== activeMark) selectMark(key);
      const player = $('studyPlayer');
      if (player.readyState >= 1) player.currentTime = m.seconds;
      else player.onloadedmetadata = () => { player.currentTime = m.seconds; };
    };
    return button;
  }));
  selectMark(marks.some(([k]) => k === preferred) ? preferred : '');
}

async function loadTake() {
  const sequence = ++reviewSequence;
  const take = $('reviewTake').value, player = $('studyPlayer');
  player.pause();
  player.removeAttribute('src');
  player.onloadedmetadata = null;
  player.load();
  $('reviewMedia').hidden = !take || !studyData.takes[take];
  $('reviewMark').disabled = true;
  showMarks('');
  loadDecision();
  const historical = take && take !== state.rows[Number($('reviewRow').value)]?.takeId;
  $('reviewDecision').hidden = historical || !studyData.outcomes.length;
  $('historicalReview').hidden = !historical;
  if (!$('reviewMedia').hidden) {
    const data = await (await request('study-play/' + take)).json();
    if (sequence === reviewSequence && $('studyDialog').open) {
      player.src = data.url;
      player.load();
    }
  }
}

async function loadRow() {
  const index = Number($('reviewRow').value);
  const row = state.rows[index];
  $('reviewContent').hidden = !row;
  if (!row) return;
  const pairs = Object.entries(studyData.takes).filter(([,v]) => v.index === index).map(([k,v]) => [k,v.file]);
  for (const m of Object.values(studyData.marks)) {
    if (m.row === index && !pairs.some(([k]) => k === m.take)) pairs.push([m.take,t('arMissing')+' · '+m.take]);
  }
  setOptions($('reviewTake'),pairs,row.takeId);
  $('reviewTake').disabled = !pairs.length;
  setOptions($('reviewOutcome'), studyData.outcomes.map(o => [o,o]), $('reviewOutcome').value);
  $('reviewSetup').hidden = Boolean(studyData.outcomes.length);
  $('reviewDecision').hidden = !studyData.outcomes.length;
  await loadTake();
}

function acceptDiscard(...editors) {
  const affected = editors.length ? editors : [...dirtyEditors];
  if (affected.some(editor => dirtyEditors.has(editor)) && !confirm(t('arDiscard'))) return false;
  for (const editor of affected) dirtyEditors.delete(editor);
  return true;
}

function setDraftReadOnly(locked) {
  $('studyDraftHint').hidden = !locked;
  for (const control of $('studyInputs').querySelectorAll('button,select,video,a')) control.inert = locked;
  for (const field of $('studyInputs').querySelectorAll('input,textarea')) field.readOnly = locked;
  if (locked) {
    $('studyPlayer').pause();
    $('studyDraftHint').scrollIntoView({block:'center'});
  }
}

async function openStudy(panel) {
  studyData = await (await request('study')).json();
  if (!studyData.id || state.studyId !== studyData.id) throw Error(t('planChanged'));
  studyPanel = panel;
  setDraftReadOnly(false);
  dirtyEditors.clear();
  $('studyNotice').textContent = '';
  $('studyPlanning').hidden = panel !== 'plan';
  $('studyReviewing').hidden = panel !== 'review';
  $('studyReports').hidden = panel !== 'reports';
  $('studyTitle').textContent = 'ARRIVE 2.0 · '+t({plan:'arProtocol',review:'arReview',reports:'arReport'}[panel]);
  $('studyDialog').showModal();
  if (panel === 'plan') {
    const items = arriveLinks.map((_,i) => [String(i+1), (i+1)+'. '+t('arriveItem'+(i+1))]);
    setOptions($('studyItem'), [['animals',t('arGroup')+' / '+t('arUnit')],['outcomes',t('arOutcome')],...items], '1');
    loadItem();
  } else if (panel === 'review') {
    setOptions($('reviewRow'), state.rows.map((r,i) => [String(i),[i+1,r.id,r.stage,t('day')+' '+r.dia,t('trial')+' '+r.trial].join(' · ')]),String(state.selected));
    await loadRow();
  } else {
    const archived = await (await request('study-archives')).json();
    setOptions($('reportStudy'), [[studyData.id,t('arCurrent')],...archived.map(v=>[v.id,new Date(v.at*1000).toLocaleString(locale)+' · '+v.id.slice(0,6)])],studyData.id);
  }
}

function markKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
}

function toggleStudyAbout(open) {
  $('studyAboutToggle').setAttribute('aria-expanded', String(open));
  $('studyAbout').hidden = !open;
}

function initializeStudy() {
  $('studyAboutToggle').onclick = () => toggleStudyAbout($('studyAbout').hidden);
  $('studyMode').onchange = run(async () => {
    const on = $('studyMode').value === 'arrive';
    try { await post('study-mode',{guided:on,study:state.studyId || ''}); }
    finally { renderStudy(); }
  });
  $('studyPlan').onclick = run(() => openStudy('plan'));
  $('studyReview').onclick = run(() => openStudy('review'));
  $('studyExport').onclick = run(() => openStudy('reports'));
  $('studyDialog').addEventListener('input', ({target}) => {
    if (!target.matches('textarea,input,#reviewStatus')) return;
    const editor = target.id === 'momentNote' ? 'note' : target.closest('#reviewDecision') ? 'decision' : 'plan';
    dirtyEditors.add(editor);
    if (target.id === 'reviewReason' || target.id === 'reviewStatus') updateReasonRequirement();
  });
  $('studyDialog').addEventListener('cancel', e => { if (studyPending || !acceptDiscard()) e.preventDefault(); });
  $('studyClose').onclick = () => { if (!studyPending && acceptDiscard()) $('studyDialog').close(); };
  $('studyDialog').onclose = () => {
    if ($('studyDialog').open) return;
    ++reviewSequence;
    const player = $('studyPlayer');
    player.pause();
    player.removeAttribute('src');
    player.load();
  };
  for (const [id,handler] of [['studyItem',loadItem],['studyAnimal',groupFields],['reviewRow',loadRow],['reviewTake',loadTake],['reviewOutcome',loadDecision]]) {
    const select = $(id);
    select.onchange = studyAction(async () => {
      const editors = id === 'reviewOutcome' ? ['decision'] : id.startsWith('review') ? ['note','decision'] : ['plan'];
      if (!acceptDiscard(...editors)) { select.value = select.dataset.previous; return; }
      select.dataset.previous = select.value;
      await handler();
    });
  }
  $('studySave').onclick = studyAction(async () => {
    const key = $('studyItem').value;
    if (key === 'animals') await editStudy('animals',$('studyAnimal').value,{group:$('studyGroup').value,unit:$('studyUnit').value},studyBaseline);
    else if (key === 'outcomes') await editStudy('outcomes','',$('studyMeasures').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),studyBaseline);
    else await editStudy('items',key,$('studyText').value,studyBaseline);
    loadItem();
  });
  $('markMoment').onclick = run(async () => {
    if (marking || state.job?.status !== 'recording') return;
    marking = true;
    $('markMoment').disabled = true;
    const take = state.job.id;
    try {
      const tick = performance.now();
      const position = recordedJob?.id === take && recordingClock
        ? (tick - recordingClock) / 1000
        : state.now - state.job.startedAt + (tick - snapshotClock) / 1000;
      const response = await post('study-mark',{study:state.studyId,take,key:markKey(),seconds:Math.max(0,position)});
      receiptTake = take;
      $('momentReceipt').textContent = t('arMarked')+' · '+studyTime(response.markedSeconds);
    } finally { marking = false; renderStudy(); }
  });
  $('studyPlayer').addEventListener('loadedmetadata', () => { $('reviewMark').disabled = false; });
  $('studyPlayer').onerror = () => { if ($('studyDialog').open && $('studyPlayer').hasAttribute('src')) $('studyNotice').textContent = t('mediaReadError'); };
  $('reviewMark').onclick = studyAction(async () => {
    if (!acceptDiscard('note')) return;
    const take = $('reviewTake').value, key = markKey(), seconds = $('studyPlayer').currentTime;
    await post('study-mark',{study:studyData.id,take,key,seconds});
    studyData = await (await request('study')).json();
    showMarks(key);
  });
  $('momentSave').onclick = studyAction(async () => {
    await editStudy('marks',activeMark,{note:$('momentNote').value},noteBaseline);
    showMarks(activeMark);
  });
  const saveDecision = studyAction(async () => {
    const row = Number($('reviewRow').value), outcome = $('reviewOutcome').value;
    await editStudy('decisions','',{status:$('reviewStatus').value,reason:$('reviewReason').value,reviewer:$('reviewerName').value},decisionBaseline,{row,outcome,take:$('reviewTake').value});
    loadDecision();
  });
  $('reviewSave').onclick = () => {
    updateReasonRequirement();
    if ($('reviewReason').reportValidity()) return saveDecision();
  };
  $('reportDownload').onclick = studyAction(async () => {
    const id = $('reportStudy').value;
    save(await (await request('study-report/'+id+'?lang='+encodeURIComponent(locale))).blob(),'ARRIVE-'+id.slice(0,8)+'.xlsx');
  });
}
