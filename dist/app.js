'use strict';

const byId = id => document.getElementById(id);
const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const codes = Object.keys(goals);
const knowledgeCodes = ['O3-D', 'O5-D', 'O7-D', 'O8-D1', 'O8-D2'];
const priorCodes = ['O2', 'O2', 'O3', 'O3-D', 'O4', 'O5-D', 'O7', 'O7', 'O8', 'O8', 'O7'];
const priorSelfCodes = ['O1', 'O2', 'O3', 'O4', 'O5', 'O7', 'O8', 'O9', 'O10'];
const views = ['intro', 'quiz', 'self', 'report', 'teacher'];
const selfLabels = { alone: 'Je sais le faire', uncertain: 'J’hésite', help: 'J’ai besoin d’aide' };
const paperLabels = { R: 'R · Réussite autonome', A: 'A · Point à reprendre', '?': '? · Acquisition à confirmer' };
const resultLabels = { correct: 'Réponse correcte', wrong: 'À reprendre', format: 'Saisie à vérifier', blank: 'Sans réponse' };
const answers = questions.map(() => '');
const submitted = new Set();
const checkOrder = [];
const self = {};
const paper = {};
let current = 0;
let studentNumber = '';
let report = null;
let imported = null;
let importRevision = 0;
let manualPriorities = null;
let editedComment = null;
const planStatusLabels = {
  acquired: 'Acquis',
  practice: 'À retravailler',
  confirm: 'À confirmer',
  unobserved: 'Sans observation · à évaluer'
};
const isOfficialSite = location.origin === 'https://gpdiag.netlify.app' &&
  new URLSearchParams(location.search).get('mode') !== 'local';
const netlifyForm = document.forms.namedItem('gpdiag-diagnostic');
let transmission = 'idle';

function show(view, focus) {
  for (const id of views) byId(id).hidden = id !== view;
  byId(focus).focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function normalizeCode(value) {
  return /^[0-9]{1,3}$/.test(value) && Number(value) > 0 ? String(Number(value)).padStart(2, '0') : '';
}

function assess(question, response) {
  if (!response) return 'blank';
  return (question.accepted || [question.answer]).includes(response) ? 'correct' : 'wrong';
}

function regionCodes(question) {
  return [...question.figure.matchAll(/data-(?:arc|region)="([^"]+)"/g)].map(match => match[1]);
}

function targetValue(element) {
  return element.dataset.arc || element.dataset.region;
}

function readyToCheck(question, answer) {
  if (!answer) return false;
  return question.type !== 'pair' || answer.split(',').length === 2;
}


function validAnswer(question, answer) {
  if (answer === '') return true;
  if (typeof answer !== 'string') return false;
  if (question.options) return /^(0|[1-9]\d*)$/.test(answer) && Number(answer) < question.options.length;
  const parts = answer.split(',');
  const available = regionCodes(question);
  if (!readyToCheck(question, answer) || (question.type === 'angle' && parts.length !== 1)) return false;
  return parts.join(',') === [...new Set(parts)].sort().join(',') && parts.every(part => available.includes(part));
}

function updateQuizSelection() {
  const selected = new Set(answers[current] ? answers[current].split(',') : []);
  for (const target of byId('exercise').querySelectorAll('[data-arc], [data-region]')) {
    target.setAttribute('aria-pressed', selected.has(targetValue(target)));
  }
  const status = byId('selection-status');
  if (status) {
    const arc = questions[current].type === 'arc';
    const wording = selected.size === 1 ? (arc ? ' portion sélectionnée' : ' angle sélectionné') :
      (arc ? ' portions sélectionnées' : ' angles sélectionnés');
    status.textContent = selected.size ? selected.size + wording : (arc ? 'Aucune portion sélectionnée' : 'Aucun angle sélectionné');
    byId('clear-regions').disabled = !selected.size;
  }
  const question = questions[current];
  const locked = submitted.has(question.id);
  byId('next').disabled = !locked && !readyToCheck(question, answers[current]);
}

function toggleRegion(target) {
  const question = questions[current];
  if (submitted.has(question.id)) return;
  const selected = new Set(answers[current] ? answers[current].split(',') : []);
  const value = targetValue(target);
  if (selected.has(value)) selected.delete(value);
  else if (question.type === 'angle') {
    selected.clear();
    selected.add(value);
  } else {
    if (question.type === 'pair' && selected.size === 2) return;
    selected.add(value);
  }
  answers[current] = [...selected].sort().join(',');
  updateQuizSelection();
}

function renderQuiz(index) {
  current = index;
  const question = questions[index];
  byId('quiz-progress').textContent = 'Question ' + (index + 1) + ' sur ' + questions.length;
  byId('quiz-code').textContent = 'Élève ' + studentNumber;
  byId('question-progress').max = questions.length;
  byId('question-progress').value = submitted.size;
  byId('questions').innerHTML = questions.map((item, i) =>
    '<button type="button" data-index="' + i + '" aria-label="Question ' + (i + 1) + (submitted.has(item.id) ? ', réponse enregistrée' : '') + '"' +
    (i === index ? ' aria-current="step"' : '') + (submitted.has(item.id) ? ' class="answered"' : '') + '>' + (i + 1) + '</button>').join('');
  const interactive = Boolean(question.type);
  const locked = submitted.has(question.id);
  const instruction = { arc: 'Sélectionne toutes les portions qui forment l’arc. Pour retirer une portion, sélectionne-la à nouveau.',
    angle: 'Clique dans la région de l’angle choisi.', pair: 'Sélectionne deux angles. Pour en retirer un, sélectionne-le à nouveau.' };
  const choices = interactive ? '' :
    '<fieldset class="choices"><legend class="visually-hidden">Réponses proposées</legend>' + question.options.map((option, i) =>
      '<label class="option"><input type="radio" name="answer" value="' + i + '"' + (answers[index] === String(i) ? ' checked' : '') +
      '><span>' + option + '</span></label>').join('') + '</fieldset>';
  byId('exercise').innerHTML = '<div class="exercise-copy"><h2 id="exercise-title" tabindex="-1">' + question.title + '</h2>' +
    '<p class="prompt">' + question.prompt + '</p></div>' +
    (interactive && !locked ? '<p class="instruction">' + instruction[question.type] + '</p>' : '') +
    '<div class="figure-panel">' + question.figure + '</div>' +
    (interactive ? (locked ? '' : '<div class="arc-actions"><span id="selection-status" role="status"></span><button type="button" class="text-button" id="clear-regions">Effacer la sélection</button></div>') : choices);
  updateQuizSelection();
  if (locked) {
    for (const target of byId('exercise').querySelectorAll('[data-arc], [data-region]')) {
      target.setAttribute('tabindex', '-1');
      target.setAttribute('aria-disabled', 'true');
    }
    for (const input of byId('exercise').querySelectorAll('input[name="answer"]')) input.disabled = true;
    byId('exercise').insertAdjacentHTML('beforeend', '<p class="note">Réponse enregistrée.</p>');
  }
  byId('previous').disabled = index === 0;
  byId('skip-question').hidden = locked;
  byId('next').textContent = !locked ? 'Enregistrer et continuer' :
    index === questions.length - 1 ? 'Continuer vers l’autoévaluation' : 'Question suivante';
  show('quiz', 'exercise-title');

}

function optionList(labels, selected, empty) {
  return '<option value="">' + empty + '</option>' + Object.entries(labels).map(([code, label]) =>
    '<option value="' + code + '"' + (selected === code ? ' selected' : '') + '>' + label + '</option>').join('');
}

function renderSelf() {
  const missing = questions.length - submitted.size;
  byId('online-send-note').hidden = !isOfficialSite;
  byId('submit-self').textContent = 'Terminer le diagnostic';
  byId('self-status').textContent = missing ? missing + (missing === 1 ? ' question sans réponse.' : ' questions sans réponse.') : '';
  byId('self-fields').innerHTML = knowledgeCodes.map(code =>
    '<div class="rubric-row"><label for="self-' + code + '">' + goals[code][0] +
    '</label><select required data-code="' + code + '" id="self-' + code + '">' +
    optionList(selfLabels, self[code], 'Choisir une réponse') + '</select></div>').join('');
  show('self', 'self-title');
}

function makeReport() {
  return { version: 6, studentNumber, responses: Object.fromEntries(questions.map((question, index) =>
    [question.id, submitted.has(question.id) ? answers[index] : ''])), checkOrder: [...checkOrder], self: { ...self } };
}

function observations(data, code) {
  if (data.version < 3) return data.items.map((status, index) => ({ status, code: priorCodes[index] })).filter(entry => entry.code === code);
  return questions.filter(question => question.code === code && Object.hasOwn(data.responses, question.id)).map(question => {
    const answer = data.responses[question.id];
    return { question, answer, status: assess(question, answer) };
  });
}

function displaySummary(items) {
  if (!items.length) return '—';
  const correct = items.filter(item => item.status === 'correct').length;
  const unanswered = items.filter(item => item.status === 'blank' || item.status === 'format').length;
  return correct + ' sur ' + items.length + (unanswered ? ' · ' + unanswered + ' sans réponse ou à vérifier' : '');
}

function selectedAnswer({ question, answer }) {
  if (!answer) return '';
  return question.options ? question.options[Number(answer)] : answer.split(',').map(key => question.labels?.[key] || key).join(', ');
}

function diagnosticNote({ question, answer, status }) {
  if (status !== 'wrong') return '';
  if (question.options) return question.feedback[answer] || '';
  if (question.type === 'pair') {
    const [left, right] = answer.split(',');
    const sameVertex = left[0] === right[0];
    const sectorGap = Math.abs(Number(left[1]) - Number(right[1]));
    if (sameVertex) return sectorGap === 2 ?
      'Les angles choisis sont opposés par le sommet.' : 'Les angles choisis sont adjacents.';
    if (sectorGap === 0) return 'Les angles choisis sont correspondants.';
    if (['a2,b0', 'a3,b1'].includes(answer)) return 'Les angles choisis sont alternes-internes.';
    return 'Cette sélection est à comparer avec une paire qui respecte les positions demandées.';
  }
  if (question.type === 'angle') return '';
  const expected = question.answer.split(',');
  const selected = answer.split(',');
  if (selected.every(part => !expected.includes(part)) && selected.length === regionCodes(question).length - expected.length) {
    return 'L’autre arc, celui qui passe par le sommet de l’angle, a été sélectionné.';
  }
  if (selected.every(part => expected.includes(part))) return 'Une partie de l’arc est repérée. Il manque une ou plusieurs portions.';
  return 'La sélection contient au moins une portion qui ne fait pas partie de l’arc demandé.';
}

function questionDetails(data) {
  if (data.version < 3) return '<p class="note">Ce bilan ancien contient les résultats par question, sans les choix détaillés.</p>';
  return '<details class="review"><summary>Voir les réponses item par item</summary>' +
    ([4, 5].includes(data.version) ? '<p class="note">Ce bilan provient d’une version qui affichait une correction après chaque réponse.</p>' : '') +
    '<ol class="answers">' + questions.filter(question => Object.hasOwn(data.responses, question.id)).map(question => {
      const answer = data.responses[question.id];
      const entry = { question, answer, status: assess(question, answer) };
      const selected = selectedAnswer(entry);
      const diagnosis = diagnosticNote(entry);
      return '<li><strong>' + question.title + '</strong> · <span data-result="' + entry.status + '">' + resultLabels[entry.status] + '</span><p>' + question.prompt + '</p>' +
        (selected ? '<p><b>Réponse donnée</b> ' + escapeText(selected) + '</p>' : '') +
        (diagnosis ? '<p>' + escapeText(diagnosis) + '</p>' : '') + '<p>' + question.explanation + '</p></li>';
    }).join('') + '</ol></details>';
}

function downloadReport() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'diagnostic-' + report.studentNumber + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function refreshTransmission() {
  const status = byId('send-status');
  const retry = byId('retry-report');
  const pending = transmission === 'pending';
  retry.hidden = transmission !== 'failed';
  byId('new-student').disabled = pending;
  status.dataset.state = transmission;
  status.textContent = {
    idle: '',
    pending: 'Transmission des réponses…',
    sent: 'Réponses transmises à ton enseignant.',
    failed: 'Les réponses n’ont pas été transmises. Réessaie ou télécharge le fichier.',
    unavailable: 'L’envoi en ligne est indisponible. Télécharge le fichier de réponses pour le remettre à ton enseignant.'
  }[transmission];
}

async function sendReport() {
  if (!isOfficialSite || transmission === 'pending' || transmission === 'sent') return;
  if (!netlifyForm || netlifyForm.hasAttribute('data-netlify') || !netlifyForm.elements.namedItem('form-name')) {
    transmission = 'unavailable';
    refreshTransmission();
    return;
  }
  transmission = 'pending';
  refreshTransmission();
  const fields = new URLSearchParams({
    'form-name': netlifyForm.name,
    'site-web': '',
    'numero-eleve': report.studentNumber,
    resultats: knowledgeCodes.map(code => code + ' : ' + displaySummary(observations(report, code))).join(' | '),
    bilan: JSON.stringify(report)
  });
  try {
    const response = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: fields,
      signal: AbortSignal.timeout(12000)
    });
    transmission = response.ok ? 'sent' : 'failed';
  } catch {
    transmission = 'failed';
  }
  refreshTransmission();
}

function renderReport() {
  report = makeReport();
  transmission = 'idle';
  byId('report').innerHTML = '<h2 id="report-title" tabindex="-1">Diagnostic terminé</h2>' +
    '<p>Ton enseignant préparera ton bilan après l’écrit formatif.</p>' +
    (!isOfficialSite ? '<p>Télécharge le fichier de réponses et remets-le à ton enseignant.</p>' : '') +
    '<p id="send-status" role="status"></p>' +
    '<div class="actions"><button id="download" class="primary" type="button">Télécharger mes réponses</button>' +
    '<button id="retry-report" class="secondary" type="button" hidden>Réessayer l’envoi</button>' +
    '<button id="new-student" class="text-button" type="button">Nouvel élève</button></div>';
  byId('download').addEventListener('click', downloadReport);
  byId('retry-report').addEventListener('click', sendReport);
  byId('new-student').addEventListener('click', () => {
    if (transmission !== 'sent' && !window.confirm('As-tu téléchargé tes réponses ? Les réponses de cet élève seront effacées de l’écran.')) return;
    answers.fill('');
    submitted.clear();
    checkOrder.length = 0;
    knowledgeCodes.forEach(code => delete self[code]);
    studentNumber = '';
    report = null;
    byId('report').innerHTML = '';
    byId('start-form').reset();
    show('intro', 'intro-title');
  });
  show('report', 'report-title');
  sendReport();
}

function validTeacherState(teacher) {
  if (teacher === undefined) return true;
  if (!teacher || typeof teacher !== 'object' || Array.isArray(teacher)) return false;
  if (!teacher.paper || typeof teacher.paper !== 'object' || Array.isArray(teacher.paper) ||
      !Object.entries(teacher.paper).every(([code, value]) => (codes.includes(code) || ['O6', 'O12'].includes(code)) && ['', 'R', 'A', '?'].includes(value))) return false;
  if (typeof teacher.comment !== 'string' || teacher.comment.length > 1600) return false;
  return teacher.priorities === undefined || (Array.isArray(teacher.priorities) && teacher.priorities.length === 2 &&
    teacher.priorities.every(code => code === '' || codes.includes(code) || ['O6', 'O12'].includes(code)) &&
    (!teacher.priorities[0] || teacher.priorities[0] !== teacher.priorities[1]));
}

function validImport(data) {
  if (!data || !validTeacherState(data.teacher) || typeof data.studentNumber !== 'string' || normalizeCode(data.studentNumber) !== data.studentNumber ||
      !data.self || typeof data.self !== 'object') return false;
  if ([3, 4, 5, 6].includes(data.version)) {
    const applicable = data.version === 3 ? previousQuestions.slice(0, 15) : data.version === 4 ? previousQuestions : questions;
    if (!data.responses || typeof data.responses !== 'object' ||
        Object.keys(data.responses).length !== applicable.length ||
        !knowledgeCodes.every(code => Object.hasOwn(selfLabels, data.self[code])) ||
        !applicable.every(question => Object.hasOwn(data.responses, question.id) && validAnswer(question, data.responses[question.id]))) return false;
    if (data.version === 3) return true;
    const validated = applicable.filter(question => data.responses[question.id]).map(question => question.id);
    return Array.isArray(data.checkOrder) && data.checkOrder.length === validated.length &&
      new Set(data.checkOrder).size === validated.length && data.checkOrder.every(id => validated.includes(id));
  }
  return [1, 2].includes(data.version) && Array.isArray(data.items) &&
    data.items.length === (data.version === 1 ? 10 : priorCodes.length) &&
    data.items.every(value => Object.hasOwn(resultLabels, value)) &&
    priorSelfCodes.every(code => Object.hasOwn(selfLabels, data.self[code]));
}

function renderPaper() {
  byId('paper-fields').innerHTML = codes.map(code => '<div class="rubric-row"><label for="paper-' + code +
    '"><small>' + code + '</small> ' + goals[code][0] + '</label><select data-code="' + code + '" id="paper-' + code + '">' +
    optionList(code === 'O12' ? { R: 'R · Preuve individuelle réussie avec le guidage prévu', A: 'A · Point à reprendre', '?': '? · Trace individuelle insuffisante ou aide supplémentaire' } : code === 'O11a' ? { R: 'R · Conjecture individuelle formulée', A: 'A · Point à reprendre', '?': '? · Production du binôme seule ou trace insuffisante' } : paperLabels, paper[code], 'Aucune observation saisie') + '</select></div>').join('');
  byId('teacher-form').hidden = false;
}

function planAssessment(code) {
  const items = observations(imported, code);
  const correct = items.filter(item => item.status === 'correct').length;
  const wrong = items.filter(item => item.status === 'wrong').length;

  if (paper[code] === 'A') {
    return { status: 'practice', rank: 0, reason: 'Une production sur papier montre un point à reprendre.' };
  }
  if (paper[code] === 'R') {
    return wrong ? { status: 'confirm', reason: 'La réussite sur papier et le résultat en ligne diffèrent. Vérifier sur une autre figure.' } :
      { status: 'acquired', reason: ['O11a', 'O12'].includes(code) ?
        'Trace individuelle réussie, dans les conditions de guidage prévues pour cet objectif.' : 'Réussite autonome relevée par l’enseignant.' };
  }
  if (wrong >= 2) {
    return { status: 'practice', rank: 1, reason: 'Plusieurs réponses validées en ligne montrent un point à reprendre.' };
  }
  if (paper[code] === '?') {
    return { status: 'confirm', reason: 'L’observation sur papier demande une vérification.' };
  }
  if (!correct && !wrong) {
    return { status: 'unobserved', reason: 'Aucune production exploitable. Prévoir une courte tâche pour observer cet objectif.' };
  }
  if (correct >= 2 && correct === items.length) {
    if (['O7-D', 'O8-D1', 'O8-D2'].includes(code)) {
      return { status: 'confirm', reason: 'Reconnaissance réussie en ligne. Vérifier la formulation individuelle au cahier, sans aide-mémoire.' };
    }
    return { status: 'acquired', reason: [4, 5].includes(imported.version) ? 'Les réponses en ligne concordent. Certaines ont pu suivre un retour du site.' : 'Les réponses en ligne concordent dans les situations proposées.' };
  }
  return { status: 'confirm', reason: 'Les réponses en ligne donnent une indication à vérifier.' };
}

function expressesUncertainty(code) {
  return ['help', 'uncertain'].includes(imported.self[code]);
}

function commentIdeas(assessment) {
  const pairs = [
    ['O3-D', 'O3', 'les angles formés par des sécantes'],
    ['O5-D', 'O5', 'l’arc intercepté et son secteur au centre'],
    ['O7-D', 'O7', 'le théorème de l’angle inscrit'],
    ['O8-D1', 'O8', 'le cercle de Thalès (sens direct)'],
    ['O8-D2', 'O8', 'le cercle de Thalès (réciproque)']
  ];
  const ideas = [];
  for (const [knowledge, application, topic] of pairs) {
    const online = observations(imported, knowledge);
    const correct = online.filter(item => item.status === 'correct').length;
    const wrong = online.filter(item => item.status === 'wrong').length;
    if (wrong >= 2 && paper[application] === 'R') {
      ideas.push('Pour ' + topic + ', l’application sur papier est réussie, mais plusieurs réponses en ligne sont à reprendre. Vérifier si la difficulté tient à la reconnaissance ou à la formulation de la propriété (' + knowledge + ').');
    } else if (correct >= 2 && correct === online.length && paper[application] === 'A') {
      ideas.push('Pour ' + topic + ', les réponses en ligne sont correctes et une difficulté apparaît sur papier. Examiner si le choix de la propriété ou son application est à retravailler (' + application + ').');
    } else if (wrong >= 2 && paper[application] === 'A') {
      ideas.push('Pour ' + topic + ', des difficultés apparaissent en ligne et sur papier. Reprendre la propriété sur une figure, puis vérifier son application (' + knowledge + ', ' + application + ').');
    }
  }
  if (paper.O10 === 'A' && ['O3', 'O7', 'O8'].filter(code => paper[code] === 'R').length >= 2) {
    ideas.push('Plusieurs applications sont réussies séparément. Dans le problème de synthèse (O10), vérifier où le choix ou l’enchaînement des propriétés pose problème.');
  }
  const hesitation = codes.find(code => assessment[code].status === 'acquired' && expressesUncertainty(code));
  if (hesitation) {
    ideas.push('Pour ' + hesitation + ', l’élève exprime une hésitation malgré sa réussite. Valoriser la réussite et proposer une tâche autonome pour consolider sa confiance.');
  }
  const overestimation = codes.find(code => assessment[code].status === 'practice' && imported.self[code] === 'alone');
  if (overestimation) {
    ideas.push('Pour ' + overestimation + ', l’élève se dit à l’aise. Reprendre avec lui un exemple de sa production pour lui permettre de situer la difficulté.');
  }
  return ideas.slice(0, 3).join('\n\n');
}

function renderPlan(focusId) {
  const assessment = Object.fromEntries(codes.map(code => [code, planAssessment(code)]));
  const suggested = codes.filter(code => assessment[code].status === 'practice')
    .sort((a, b) => assessment[a].rank - assessment[b].rank ||
      Number(expressesUncertainty(b)) - Number(expressesUncertainty(a))).slice(0, 2);
  const selected = manualPriorities ?? [suggested[0] || '', suggested[1] || ''];
  const selections = selected.map((code, index) =>
    '<div class="rubric-row"><label for="priority-' + index + '">Priorité ' + (index + 1) +
    '</label><select id="priority-' + index + '"><option value="">Aucun objectif</option>' +
    codes.map(option => '<option value="' + option + '"' + (option === code ? ' selected' : '') +
      (option === selected[1 - index] ? ' disabled' : '') + '>' + option + ' · ' + goals[option][0] +
      '</option>').join('') + '</select></div>').join('');
  const recommendations = selected.filter(Boolean).map(code => {
    const { status, reason } = assessment[code];
    return '<article class="result"><h4>' + code + ' · ' + goals[code][0] + '</h4><p><b>' +
      planStatusLabels[status] + '.</b> ' + reason + '</p><p>' + goals[code][1] +
      '</p><p class="note">' + goals[code][2] + '</p></article>';
  }).join('');
  const groups = Object.entries(planStatusLabels).map(([status, label]) => {
    const entries = codes.filter(code => assessment[code].status === status);
    return '<section class="status-' + status + '"><h5>' + label + '</h5><p>' + (entries.join(', ') || 'Aucun') + '</p></section>';
  }).join('');
  const toCheck = codes.some(code => ['unobserved', 'confirm'].includes(assessment[code].status));
  const hasAcquired = codes.some(code => assessment[code].status === 'acquired');
  const nextSteps = [];
  if (!suggested.length && !recommendations && hasAcquired) {
    nextSteps.push('Pour les acquis consolidés, proposez un problème supplémentaire ou une recherche de preuve, sans évaluer la preuve.');
  }
  if (toCheck) {
    nextSteps.push('Prévoyez une tâche courte pour les objectifs à confirmer ou sans observation.');
  }
  const nextStep = nextSteps.length ? '<p>' + nextSteps.join(' ') + '</p>' : '';
  const traceRows = codes.map(code => '<tr><th scope="row"><small>' + code + '</small>' + goals[code][0] +
    '</th><td>' + planStatusLabels[assessment[code].status] + '<br><span class="note">' + assessment[code].reason +
    '</span></td><td>' + displaySummary(observations(imported, code)) + '</td><td>' +
    (paperLabels[paper[code]] || '—') + '</td><td>' + (selfLabels[imported.self[code]] || '—') + '</td></tr>').join('');

  const suggestedComment = commentIdeas(assessment);
  const comment = editedComment ?? suggestedComment;
  byId('plan').innerHTML = '<h3 id="plan-title" tabindex="-1">Proposition pour l’élève ' + imported.studentNumber + '</h3>' +
    '<section class="plan-controls"><h4>Priorités du plan</h4><p>' + (suggested.length ?
      'Suggestions du site · ' + suggested.join(', ') + '. Vous pouvez les modifier.' :
      'Aucune priorité de remédiation proposée à partir des traces disponibles. Vous pouvez choisir un objectif.') +
    '</p><p class="note">Pour un élève en difficulté, retenez une ou deux priorités accessibles qui débloquent la suite, plutôt que de tout reprendre à la fois.</p>' + selections + (manualPriorities ?
      '<button id="restore-priorities" type="button" class="secondary">Reprendre les suggestions</button>' : '') +
    '</section>' + recommendations + nextStep +
    '<section class="plan-overview"><h4>État des objectifs</h4><div>' + groups + '</div></section>' +
    '<section class="plan-comment"><label for="teacher-comment">Commentaire de l’enseignant et priorités de travail</label>' +
    '<p class="note">Les commentaires suggérés sont des hypothèses à vérifier sur les productions. Adaptez le texte avant de le transmettre à l’élève.</p>' +
    '<textarea id="teacher-comment" rows="6">' + escapeText(comment) + '</textarea>' +
    '<div class="comment-print"><h4>Commentaire de l’enseignant et priorités de travail</h4><p id="printed-comment">' +
    escapeText(comment) + '</p></div></section>' +
    '<details class="review"><summary>Voir les traces par objectif</summary><div class="table-wrap"><table><thead><tr>' +
    '<th scope="col">Objectif</th><th scope="col">État et repère</th><th scope="col">En ligne</th>' +
    '<th scope="col">Sur papier</th><th scope="col">Autoévaluation</th></tr></thead><tbody>' + traceRows + '</tbody></table></div></details>' +
     '<div class="actions"><button id="download-sheet" type="button" class="primary">Télécharger la fiche élève (PDF)</button>' +
    '<button id="print-plan" type="button" class="secondary">Imprimer le bilan détaillé</button></div>' +
    '<p id="pdf-status" class="note" role="status" aria-live="polite"></p>';

  selected.forEach((code, index) => {
    byId('priority-' + index).addEventListener('change', event => {
      manualPriorities = [...selected];
      manualPriorities[index] = event.target.value;
      renderPlan(event.target.id);
    });
  });
  byId('restore-priorities')?.addEventListener('click', () => {
    manualPriorities = null;
    renderPlan('priority-0');
  });
  byId('teacher-comment').addEventListener('input', event => {
    editedComment = event.target.value;
    byId('printed-comment').textContent = editedComment;
  });
  byId('download-sheet').addEventListener('click', async () => {
    const button = byId('download-sheet');
    button.disabled = true;
    byId('pdf-status').textContent = 'Préparation de la fiche recto verso…';
    try {
      const statuses = Object.fromEntries(codes.map(code => [code, planAssessment(code).status]));
      const bytes = await StudentSheet.create({studentNumber: imported.studentNumber, assessments: statuses,
        comment: byId('teacher-comment').value, demo: imported.demo === true});
      const url = URL.createObjectURL(new Blob([bytes], {type: 'application/pdf'}));
      const link = document.createElement('a'); link.href = url;
      link.download = 'fiche-individuelle-' + imported.studentNumber + '.pdf';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      byId('pdf-status').textContent = 'Fiche téléchargée : diagnostic et commentaire au recto, ressources au verso. Les cases « J’ai retravaillé » restent à l’élève.';
    } catch (error) { byId('pdf-status').textContent = error.message || 'Le PDF n’a pas pu être préparé. Réessayez.'; }
    finally { button.disabled = false; }
  });
  byId('print-plan').addEventListener('click', () => window.print());
  if (focusId) byId(focusId).focus({ preventScroll: true });
}

byId('start-form').addEventListener('submit', event => {
  event.preventDefault();
  studentNumber = normalizeCode(byId('student-number').value);
  if (!studentNumber) {
    byId('student-number').setCustomValidity('Entre le numéro donné par ton enseignant, entre 1 et 999.');
    byId('student-number').reportValidity();
    return;
  }
  renderQuiz(0);
});
byId('student-number').addEventListener('input', event => event.target.setCustomValidity(''));
byId('questions').addEventListener('click', event => {
  const button = event.target.closest('[data-index]');
  if (button) renderQuiz(Number(button.dataset.index));
});
byId('question').addEventListener('input', event => {
  if (event.target.name !== 'answer' || submitted.has(questions[current].id)) return;
  answers[current] = event.target.value;
  updateQuizSelection();
});
byId('exercise').addEventListener('click', event => {
  const target = event.target.closest('[data-arc], [data-region]');
  if (target) toggleRegion(target);
  if (event.target.id === 'clear-regions') {
    answers[current] = '';
    updateQuizSelection();
  }
});
byId('exercise').addEventListener('keydown', event => {
  if (!event.target.matches('[data-arc], [data-region]') || ![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  toggleRegion(event.target);
});
byId('previous').addEventListener('click', () => renderQuiz(current - 1));
function advanceQuiz() {
  if (current === questions.length - 1) renderSelf();
  else renderQuiz(current + 1);
}

byId('question').addEventListener('submit', event => {
  event.preventDefault();
  const question = questions[current];
  if (submitted.has(question.id)) {
    advanceQuiz();
    return;
  }
  if (!readyToCheck(question, answers[current])) return;
  submitted.add(question.id);
  checkOrder.push(question.id);
  advanceQuiz();
});
byId('skip-question').addEventListener('click', advanceQuiz);
byId('go-self').addEventListener('click', renderSelf);
byId('back-quiz').addEventListener('click', () => renderQuiz(current));
byId('self-form').addEventListener('change', event => { self[event.target.dataset.code] = event.target.value; });
byId('self-form').addEventListener('submit', event => { event.preventDefault(); renderReport(); });
byId('open-plan').addEventListener('click', () => show('teacher', 'teacher-title'));
byId('teacher-home').addEventListener('click', () => show('intro', 'intro-title'));
function resetImport() {
  imported = null;
  manualPriorities = null;
  editedComment = null;
  codes.forEach(code => delete paper[code]);
  for (const id of ['import-review', 'plan']) byId(id).innerHTML = '';
  byId('teacher-form').hidden = true;
}

function loadImportedReport(raw) {
  try {
    const data = raw && raw.length < 16000 ? JSON.parse(raw) : null;
    if (!validImport(data)) throw new Error('Bilan non reconnu');
    resetImport();
    imported = data;
    if (data.teacher) {
      Object.assign(paper, Object.fromEntries(Object.entries(data.teacher.paper).filter(([code]) => codes.includes(code))));
      editedComment = data.teacher.comment;
      manualPriorities = data.teacher.priorities ? data.teacher.priorities.map(code => codes.includes(code) ? code : '') : null;
    }
    byId('import-status').textContent = (data.demo === true ? 'Exemple fictif chargé · Élève ' : 'Bilan chargé · Élève ') + data.studentNumber;
    byId('import-review').innerHTML = questionDetails(imported);
    renderPaper();
    if (data.teacher) renderPlan();
    return true;
  } catch {
    byId('import-status').textContent = 'Choisissez le fichier de l’élève ou collez le champ bilan de Netlify.';
    return false;
  }
}

byId('import').addEventListener('change', async event => {
  const revision = ++importRevision;
  resetImport();
  const file = event.target.files[0];
  try {
    const raw = file && file.size < 16000 ? await file.text() : '';
    if (revision === importRevision) loadImportedReport(raw);
  } catch {
    if (revision === importRevision) loadImportedReport('');
  }
});
byId('import-json').addEventListener('click', () => {
  ++importRevision;
  resetImport();
  const field = byId('report-json');
  if (loadImportedReport(field.value)) {
    field.value = '';
    byId('paste-report').open = false;
  }
});
byId('teacher-form').addEventListener('change', event => {
  paper[event.target.dataset.code] = event.target.value;
  if (byId('plan-title')) renderPlan();
});
byId('teacher-form').addEventListener('submit', event => {
  event.preventDefault();
  if (imported) renderPlan('plan-title');
});
