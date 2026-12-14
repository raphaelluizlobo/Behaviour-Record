// The English name and code form a stable value across capture devices and exports.
const rodents = ['mouse', 'rat'];
const assays = [
  {code: 'MWM', name: 'Morris Water Maze', area: 'cognition', species: rodents, hint: 'hintMwm'},
  {code: 'BM', name: 'Barnes Maze', area: 'cognition', species: rodents, hint: 'hintArena'},
  {code: 'YMT', name: 'Y-Maze Spontaneous Alternation Test', area: 'cognition', species: rodents, hint: 'hintArena'},
  {code: 'RAM', name: 'Radial Arm Maze', area: 'cognition', species: rodents, hint: 'hintArena'},
  {code: 'NOR', name: 'Novel Object Recognition', area: 'cognition', species: rodents, hint: 'hintObjects'},
  {code: 'OLT', name: 'Object Location Test', area: 'cognition', species: rodents, hint: 'hintObjects'},
  {code: 'OFT', name: 'Open Field Test', area: 'activity', species: ['mouse', 'rat', 'zebrafish'], hint: 'hintArena', legacy: 'openField'},
  {code: 'EPM', name: 'Elevated Plus Maze', area: 'anxiety', species: rodents, hint: 'hintArena', legacy: 'plusMaze'},
  {code: 'LDB', name: 'Light–Dark Box Test', area: 'anxiety', species: ['mouse', 'rat', 'zebrafish'], hint: 'hintLightDark'},
  {code: 'NTT', name: 'Novel Tank Test', area: 'anxiety', species: ['zebrafish'], hint: 'hintTank'},
  {code: 'RRT', name: 'Rotarod Test', area: 'motor', species: rodents, hint: 'hintGeneral'},
  {code: 'BBT', name: 'Balance Beam Test', area: 'motor', species: rodents, hint: 'hintGeneral'},
  {code: '3CT', name: 'Three-Chamber Social Approach Test', area: 'social', species: rodents, hint: 'hintArena'},
  {code: 'SIT', name: 'Social Interaction Test', area: 'social', species: rodents, hint: 'hintArena'},
  {code: 'ST', name: 'Shoaling Test', area: 'social', species: ['zebrafish'], hint: 'hintArena'},
  {code: 'NAO', name: 'Nocturnal Activity Observation', area: 'observation', species: ['multipleSpecies'], hint: 'hintNight', legacy: 'night'},
  {code: 'RMO', name: 'Rapid Movement Observation', area: 'observation', species: ['multipleSpecies'], hint: 'hintFast', legacy: 'fast'},
  {"code": "FC", "name": "Fear Conditioning", "pt": "Condicionamento de medo", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "CFC", "name": "Contextual Fear Conditioning", "pt": "Condicionamento de medo contextual", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "CuFC", "name": "Cued Fear Conditioning", "pt": "Condicionamento de medo por estímulo sinalizador", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "FE", "name": "Fear Extinction", "pt": "Extinção do medo condicionado", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "FPS", "name": "Fear-Potentiated Startle", "pt": "Sobressalto potencializado pelo medo", "area": "sensorimotor", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "ASR", "name": "Acoustic Startle Response", "pt": "Resposta de sobressalto acústico", "area": "sensorimotor", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "PPI", "name": "Prepulse Inhibition", "pt": "Inibição por pré-pulso", "area": "sensorimotor", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "TMA", "name": "T-Maze Alternation", "pt": "Alternância no labirinto em T", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "PA", "name": "Passive Avoidance", "pt": "Esquiva passiva", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "APA", "name": "Active Place Avoidance", "pt": "Esquiva ativa de lugar", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "CTA", "name": "Conditioned Taste Aversion", "pt": "Aversão condicionada ao sabor", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "CPP", "name": "Conditioned Place Preference", "pt": "Preferência condicionada por lugar", "area": "motivation", "species": ["mouse", "rat", "zebrafish"], "hint": "hintGeneral"},
  {"code": "CPA", "name": "Conditioned Place Aversion", "pt": "Aversão condicionada por lugar", "area": "motivation", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "OC", "name": "Operant Conditioning", "pt": "Condicionamento operante", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "PR", "name": "Progressive Ratio Schedule", "pt": "Esquema de razão progressiva", "area": "motivation", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "5-CSRTT", "name": "Five-Choice Serial Reaction Time Task", "pt": "Tarefa de tempo de reação serial de cinco escolhas", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "PAL", "name": "Paired Associates Learning", "pt": "Aprendizagem de pares associados", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "VD", "name": "Visual Discrimination", "pt": "Discriminação visual", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "RL", "name": "Reversal Learning", "pt": "Aprendizagem por reversão", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "EZM", "name": "Elevated Zero Maze", "pt": "Labirinto circular elevado", "area": "anxiety", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "NSF", "name": "Novelty-Suppressed Feeding", "pt": "Alimentação suprimida pela novidade", "area": "anxiety", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "MBT", "name": "Marble Burying Test", "pt": "Teste de enterramento de esferas", "area": "repetitive", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "SG", "name": "Self-Grooming Observation", "pt": "Observação de autolimpeza", "area": "repetitive", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "FST", "name": "Forced Swim Test", "pt": "Teste de natação forçada", "area": "coping", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "TST", "name": "Tail Suspension Test", "pt": "Teste de suspensão pela cauda", "area": "coping", "species": ["mouse"], "hint": "hintGeneral"},
  {"code": "SPT", "name": "Sucrose Preference Test", "pt": "Teste de preferência por sacarose", "area": "motivation", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "RIT", "name": "Resident–Intruder Test", "pt": "Teste residente-intruso", "area": "social", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "SRT", "name": "Social Recognition Test", "pt": "Teste de reconhecimento social", "area": "social", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "STFP", "name": "Social Transmission of Food Preference", "pt": "Transmissão social de preferência alimentar", "area": "social", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "USV", "name": "Ultrasonic Vocalization Recording", "pt": "Registro de vocalizações ultrassônicas", "area": "social", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "HCM", "name": "Home-Cage Monitoring", "pt": "Monitoramento na gaiola de alojamento", "area": "observation", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "VWR", "name": "Voluntary Wheel Running", "pt": "Corrida voluntária em roda", "area": "activity", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "GST", "name": "Grip Strength Test", "pt": "Teste de força de preensão", "area": "motor", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "GA", "name": "Gait Analysis", "pt": "Análise de marcha", "area": "motor", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "FPA", "name": "Footprint Analysis", "pt": "Análise de pegadas", "area": "motor", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "VFT", "name": "Von Frey Test", "pt": "Teste de von Frey", "area": "sensory", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "HPT", "name": "Hot Plate Test", "pt": "Teste de placa quente", "area": "sensory", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "TFT", "name": "Tail Flick Test", "pt": "Teste de retirada da cauda", "area": "sensory", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "HGT", "name": "Hargreaves Test", "pt": "Teste de Hargreaves", "area": "sensory", "species": ["mouse", "rat"], "hint": "hintInstrument"},
  {"code": "HDT", "name": "Olfactory Habituation–Dishabituation", "pt": "Habituação e desabituação olfativa", "area": "sensory", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "VMR", "name": "Visual Motor Response", "pt": "Resposta visomotora", "area": "sensorimotor", "species": ["zebrafish"], "hint": "hintGeneral"},
  {"code": "OMR", "name": "Optomotor Response", "pt": "Resposta optomotora", "area": "sensorimotor", "species": ["zebrafish"], "hint": "hintGeneral"},
  {"code": "OKR", "name": "Optokinetic Response", "pt": "Resposta optocinética", "area": "sensorimotor", "species": ["zebrafish"], "hint": "hintGeneral"},
  {"code": "MSR", "name": "Mirror Stimulation Response", "pt": "Resposta à estimulação por espelho", "area": "social", "species": ["zebrafish"], "hint": "hintGeneral"},
  {"code": "NG", "name": "Negative Geotaxis", "pt": "Geotaxia negativa", "area": "motor", "species": ["fruitFly"], "hint": "hintGeneral"},
  {"code": "DCA", "name": "Courtship Assay", "pt": "Ensaio de corte", "area": "social", "species": ["fruitFly"], "hint": "hintGeneral"},
  {"code": "CHEM", "name": "Chemotaxis Assay", "pt": "Ensaio de quimiotaxia", "area": "sensory", "species": ["nematode"], "hint": "hintGeneral"},
  {"code": "THR", "name": "Thrashing Assay", "pt": "Ensaio de flexões corporais em líquido", "area": "motor", "species": ["nematode"], "hint": "hintGeneral"},
  {"code": "NOT", "name": "Novel Object Approach Test", "pt": "Teste de aproximação de objeto novo", "area": "activity", "species": ["cattle", "dog"], "hint": "hintGeneral"},
  {"code": "NAT", "name": "Novel Arena Test", "pt": "Teste de arena nova", "area": "activity", "species": ["cattle", "dog", "bird"], "hint": "hintGeneral"},
  {"code": "TI", "name": "Tonic Immobility Test", "pt": "Teste de imobilidade tônica", "area": "coping", "species": ["bird"], "hint": "hintGeneral"},
  {"code": "NPT", "name": "Novel Person Approach Test", "pt": "Teste de aproximação de pessoa desconhecida", "area": "social", "species": ["cattle", "dog"], "hint": "hintGeneral"},
  {"code": "DFC", "name": "Delay Fear Conditioning", "pt": "Condicionamento de medo com sobreposição temporal", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "TFC", "name": "Trace Fear Conditioning", "pt": "Condicionamento de medo com intervalo temporal", "area": "cognition", "species": ["mouse", "rat"], "hint": "hintFear"},
  {"code": "EBC", "name": "Eyeblink Conditioning", "pt": "Condicionamento do piscar de olhos", "area": "cognition", "species": ["rabbit", "rat"], "hint": "hintInstrument"},
  {"code": "ART", "name": "Adhesive Removal Test", "pt": "Teste de remoção de adesivo", "area": "sensorimotor", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "CYL", "name": "Cylinder Test", "pt": "Teste do cilindro", "area": "motor", "species": ["mouse", "rat"], "hint": "hintGeneral"},
  {"code": "PER", "name": "Proboscis Extension Response Conditioning", "pt": "Condicionamento da resposta de extensão da probóscide", "area": "cognition", "species": ["honeybee"], "hint": "hintObjects"},
  {"code": "WDO", "name": "Waggle Dance Observation", "pt": "Observação da dança do requebrado", "area": "social", "species": ["honeybee"], "hint": "hintGeneral"},
  {"code": "DR", "name": "Delayed Response Task", "pt": "Tarefa de resposta com atraso", "area": "cognition", "species": ["primate"], "hint": "hintGeneral"},
  {"code": "DNMS", "name": "Delayed Nonmatching-to-Sample", "pt": "Tarefa de não pareamento com a amostra após atraso", "area": "cognition", "species": ["primate"], "hint": "hintGeneral"},
  {"code": "DRT", "name": "Detour Reaching Task", "pt": "Tarefa de alcance por desvio", "area": "cognition", "species": ["primate"], "hint": "hintGeneral"},
];

const assayValue = assay => assay.name + ' - ' + assay.code;
const assayName = assay => translations[locale]['assay' + assay.code] || (locale === 'pt-BR' && assay.pt) || assay.name;

function findAssay(value) {
  const needle = normalize(value.trim());
  return assays.find(assay => [assay.code, assay.name, assayValue(assay)].some(
    alias => normalize(alias) === needle
  ) || (assay.legacy && protocolMatches(needle, assay.legacy)));
}

function selectAnalysis(value) {
  $('analysis').value = value;
  $('analysis').dispatchEvent(new Event('change', {bubbles: true}));
  updateSelectionLabel();
  $('hint').textContent = profile(value)[1];
  $('library').close();
}

function updateSelectionLabel() {
  const assay = findAssay($('analysis').value);
  $('chosenAnalysis').textContent = assay ? assayName(assay) + ' - ' + assay.code : $('analysis').value;
}

function renderAssayList() {
  const order = $('orderAssays').value;
  const search = normalize($('assaySearch').value.trim());
  const compare = new Intl.Collator(locale, {sensitivity: 'base', numeric: true}).compare;
  const groups = new Map();
  const selected = findAssay($('analysis').value);
  for (const assay of assays) {
    const searchable = [assay.code, assay.name, assayName(assay), t(assay.area), ...assay.species.map(t)];
    if (!searchable.some(value => normalize(value).includes(search))) continue;
    const labels = order === 'species' ? assay.species : order === 'area' ? [assay.area] : [''];
    for (const label of labels) {
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(assay);
    }
  }
  const results = $('assayResults');
  results.replaceChildren();
  results.scrollTop = 0;
  if (!groups.size) results.append(element('p', t('noMatches')));
  const orderedGroups = [...groups].sort(([a], [b]) => compare(t(a), t(b)));
  for (const [label, entries] of orderedGroups) {
    const group = element('div');
    group.className = 'assay-group';
    if (label) group.append(element('h3', t(label)));
    for (const assay of entries.sort((a, b) => compare(assayName(a), assayName(b)))) {
      const button = element('button');
      button.type = 'button';
      button.className = 'assay-option';
      button.dataset.code = assay.code;
      button.setAttribute('aria-pressed', String(assay === selected));
      const name = element('strong', assayName(assay));
      const detail = element('small', order === 'area' ? assay.species.map(t).join(' · ') : t(assay.area));
      const text = element('span');
      text.append(name, detail);
      button.append(text, element('b', assay.code));
      button.onclick = () => selectAnalysis(assayValue(assay));
      group.append(button);
    }
    results.append(group);
  }
}

function initializeLibrary() {
  const sort = localStorage.assayOrder;
  $('orderAssays').value = ['species', 'area'].includes(sort) ? sort : 'name';
  $('pickAnalysis').onclick = () => {
    $('assaySearch').value = '';
    $('customAnalysis').value = findAssay($('analysis').value) ? '' : $('analysis').value;
    $('useCustom').disabled = !$('customAnalysis').value.trim();
    renderAssayList();
    $('library').showModal();
    $('assaySearch').focus();
  };
  $('closeLibrary').onclick = () => $('library').close();
  $('assaySearch').oninput = renderAssayList;
  $('orderAssays').onchange = () => {
    localStorage.assayOrder = $('orderAssays').value;
    renderAssayList();
  };
  $('customAnalysis').oninput = () => { $('useCustom').disabled = !$('customAnalysis').value.trim(); };
  $('useCustom').onclick = () => {
    const custom = $('customAnalysis').value.trim();
    if (custom) selectAnalysis(custom);
  };
}
