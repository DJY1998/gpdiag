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
const self = {};
const paper = {};
let current = 0;
let studentNumber = '';
let report = null;
let imported = null;
let importRevision = 0;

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
  return response === question.answer ? 'correct' : 'wrong';
}

function arcCodes(question) {
  return [...question.figure.matchAll(/data-arc="([A-Z]{2})"/g)].map(match => match[1]);
}

function validAnswer(question, answer) {
  if (answer === '') return true;
  if (typeof answer !== 'string') return false;
  if (question.options) return /^(0|[1-9]\d*)$/.test(answer) && Number(answer) < question.options.length;
  const parts = answer.split(',');
  const available = arcCodes(question);
  return parts.join(',') === [...new Set(parts)].sort().join(',') && parts.every(part => available.includes(part));
}

function updateQuizSelection() {
  const selected = new Set(answers[current].split(','));
  for (const arc of byId('exercise').querySelectorAll('[data-arc]')) {
    arc.setAttribute('aria-pressed', selected.has(arc.dataset.arc));
  }
  const status = byId('arc-status');
  if (status) {
    const count = answers[current] ? selected.size : 0;
    status.textContent = count ? count + (count === 1 ? ' portion sélectionnée' : ' portions sélectionnées') : 'Aucune portion sélectionnée';
    byId('clear-arcs').disabled = !count;
  }
  const currentButton = byId('questions').querySelector('[aria-current]');
  const answered = Boolean(answers[current]);
  currentButton.classList.toggle('answered', answered);
  currentButton.setAttribute('aria-label', 'Question ' + (current + 1) + (answered ? ', répondue' : ''));
  byId('question-progress').value = answers.filter(Boolean).length;
}

function toggleArc(arc) {
  const selected = new Set(answers[current] ? answers[current].split(',') : []);
  const value = arc.dataset.arc;
  if (selected.has(value)) selected.delete(value);
  else selected.add(value);
  answers[current] = [...selected].sort().join(',');
  updateQuizSelection();
}

function renderQuiz(index) {
  current = index;
  const question = questions[index];
  byId('quiz-progress').textContent = 'Question ' + (index + 1) + ' sur ' + questions.length;
  byId('quiz-code').textContent = 'Élève ' + studentNumber;
  byId('question-progress').max = questions.length;
  byId('question-progress').value = answers.filter(Boolean).length;
  byId('questions').innerHTML = questions.map((_, i) =>
    '<button type="button" data-index="' + i + '" aria-label="Question ' + (i + 1) + (answers[i] ? ', répondue' : '') + '"' +
    (i === index ? ' aria-current="step"' : '') + (answers[i] ? ' class="answered"' : '') + '>' + (i + 1) + '</button>').join('');
  const interactive = question.type === 'arc';
  const choices = interactive ? '' :
    '<fieldset class="choices"><legend class="visually-hidden">Réponses proposées</legend>' + question.options.map((option, i) =>
      '<label class="option"><input type="radio" name="answer" value="' + i + '"' + (answers[index] === String(i) ? ' checked' : '') +
      '><span>' + option + '</span></label>').join('') + '</fieldset>';
  byId('exercise').innerHTML = '<div class="exercise-copy"><h2 id="exercise-title" tabindex="-1">' + question.title + '</h2>' +
    '<p class="prompt">' + question.prompt + '</p></div>' +
    (interactive ? '<p class="instruction" id="arc-instruction">Sélectionne toutes les portions qui forment l’arc. Pour retirer une portion, sélectionne-la à nouveau.</p>' : '') +
    '<div class="figure-panel">' + question.figure + '</div>' +
    (interactive ? '<div class="arc-actions"><span id="arc-status" role="status"></span><button type="button" class="text-button" id="clear-arcs">Effacer la sélection</button></div>' : choices);
  if (interactive) updateQuizSelection();
  byId('previous').disabled = index === 0;
  byId('next').textContent = index === questions.length - 1 ? 'Continuer vers l’autoévaluation' : 'Question suivante';
  show('quiz', 'exercise-title');
}

function optionList(labels, selected, empty) {
  return '<option value="">' + empty + '</option>' + Object.entries(labels).map(([code, label]) =>
    '<option value="' + code + '"' + (selected === code ? ' selected' : '') + '>' + label + '</option>').join('');
}

function renderSelf() {
  const missing = answers.filter(answer => !answer).length;
  byId('self-status').textContent = missing ? missing + (missing === 1 ? ' question sans réponse.' : ' questions sans réponse.') : '';
  byId('self-fields').innerHTML = knowledgeCodes.map(code =>
    '<div class="rubric-row"><label for="self-' + code + '">' + goals[code][0] +
    '</label><select required data-code="' + code + '" id="self-' + code + '">' +
    optionList(selfLabels, self[code], 'Choisir une réponse') + '</select></div>').join('');
  show('self', 'self-title');
}

function makeReport() {
  return { version: 3, studentNumber, responses: Object.fromEntries(questions.map((question, index) => [question.id, answers[index]])), self: { ...self } };
}

function observations(data, code) {
  if (data.version < 3) return data.items.map((status, index) => ({ status, code: priorCodes[index] })).filter(entry => entry.code === code);
  return questions.filter(question => question.code === code).map(question => {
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
  return question.options ? question.options[Number(answer)] : answer.split(',').join(', ');
}

function diagnosticNote({ question, answer, status }) {
  if (status !== 'wrong') return '';
  if (question.options) return question.feedback[answer] || '';
  const expected = question.answer.split(',');
  const selected = answer.split(',');
  if (selected.every(part => !expected.includes(part)) && selected.length === arcCodes(question).length - expected.length) {
    return 'L’autre arc, celui qui passe par le sommet de l’angle, a été sélectionné.';
  }
  if (selected.every(part => expected.includes(part))) return 'Une partie de l’arc est repérée. Il manque une ou plusieurs portions.';
  return 'La sélection contient au moins une portion qui ne fait pas partie de l’arc demandé.';
}

function questionDetails(data, teacher = false) {
  if (data.version < 3) return '<p class="note">Ce bilan ancien contient les résultats par question, sans les choix détaillés.</p>';
  return '<details class="review"><summary>' + (teacher ? 'Voir les réponses item par item' : 'Voir mes réponses et les explications') +
    '</summary><ol class="answers">' + questions.map(question => {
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

function rowsFor(data, list, teacher = false) {
  return list.map(code => '<tr><th scope="row"><small>' + code + '</small>' + goals[code][0] + '</th><td>' +
    displaySummary(observations(data, code)) + '</td>' + (teacher ? '<td>' + (paperLabels[paper[code]] || '—') + '</td>' : '') +
    '<td>' + (selfLabels[data.self[code]] || '—') + '</td></tr>').join('');
}

function renderReport() {
  report = makeReport();
  byId('report').innerHTML = '<h2 id="report-title" tabindex="-1">Bilan de l’élève ' + studentNumber + '</h2>' +
    '<p>Télécharge le fichier à remettre à l’enseignant. Le plan de travail sera préparé après les exercices sur papier.</p>' +
    '<div class="actions"><button id="download" class="primary" type="button">Télécharger mon bilan</button>' +
    '<button id="print-report" class="secondary" type="button">Imprimer</button>' +
    '<button id="new-student" class="text-button" type="button">Nouvel élève</button></div>' +
    '<div class="table-wrap"><table><thead><tr><th scope="col">Connaissance</th><th scope="col">Réponses correctes</th><th scope="col">Mon avis</th></tr></thead><tbody>' +
    rowsFor(report, knowledgeCodes) + '</tbody></table></div>' + questionDetails(report);
  byId('download').addEventListener('click', downloadReport);
  byId('print-report').addEventListener('click', () => window.print());
  byId('new-student').addEventListener('click', () => {
    if (!window.confirm('As-tu téléchargé ton bilan ? Les réponses de cet élève seront effacées de l’écran.')) return;
    answers.fill('');
    knowledgeCodes.forEach(code => delete self[code]);
    studentNumber = '';
    report = null;
    byId('report').innerHTML = '';
    byId('start-form').reset();
    show('intro', 'intro-title');
  });
  show('report', 'report-title');
}

function validImport(data) {
  if (!data || typeof data.studentNumber !== 'string' || normalizeCode(data.studentNumber) !== data.studentNumber ||
      !data.self || typeof data.self !== 'object') return false;
  if (data.version === 3) {
    return data.responses && typeof data.responses === 'object' &&
      knowledgeCodes.every(code => Object.hasOwn(selfLabels, data.self[code])) &&
      questions.every(question => Object.hasOwn(data.responses, question.id) && validAnswer(question, data.responses[question.id]));
  }
  return [1, 2].includes(data.version) && Array.isArray(data.items) &&
    data.items.length === (data.version === 1 ? 10 : priorCodes.length) &&
    data.items.every(value => Object.hasOwn(resultLabels, value)) &&
    priorSelfCodes.every(code => Object.hasOwn(selfLabels, data.self[code]));
}

function renderPaper() {
  byId('paper-fields').innerHTML = codes.map(code => '<div class="rubric-row"><label for="paper-' + code +
    '"><small>' + code + '</small> ' + goals[code][0] + '</label><select data-code="' + code + '" id="paper-' + code + '">' +
    optionList(paperLabels, paper[code], 'Aucune observation saisie') + '</select></div>').join('');
  byId('teacher-form').hidden = false;
}

function priority(code) {
  const items = observations(imported, code);
  const wrong = items.filter(item => item.status === 'wrong').length;
  const blank = items.filter(item => item.status === 'blank' || item.status === 'format').length;
  const wantsHelp = imported.self[code] === 'help' || imported.self[code] === 'uncertain';
  if (paper[code] === 'A') return { rank: 0, reason: 'Une difficulté apparaît dans une production sur papier.' };
  if (wrong >= 2 && paper[code] !== 'R') return { rank: 1, reason: 'Plusieurs réponses sur cette connaissance sont à reprendre.' };
  if (wrong || blank || paper[code] === '?') return { rank: 2, reason: paper[code] === 'R' && wrong ?
    'Les deux traces diffèrent. Un court contrôle peut les départager.' : 'Une réponse ou une observation reste à vérifier.' };
  if (wantsHelp) return { rank: 3, reason: 'L’élève hésite ou demande de l’aide.' };
  return null;
}

function renderPlan() {
  const priorities = codes.flatMap(code => {
    const candidate = priority(code);
    return candidate ? [{ code, ...candidate }] : [];
  }).sort((a, b) => a.rank - b.rank).slice(0, 2);
  byId('plan').innerHTML = '<h3 id="plan-title" tabindex="-1">Proposition pour l’élève ' + imported.studentNumber + '</h3>' +
    (priorities.length ? priorities.map(({ code, reason }) => '<article class="result"><h4>' + code + ' · ' + goals[code][0] + '</h4><p>' +
      reason + '</p><p>' + goals[code][1] + '</p><p class="note">' + goals[code][2] + '</p></article>').join('') :
      '<p>Les traces disponibles permettent de proposer un problème de transfert.</p>') +
    '<details class="review"><summary>Voir les trois traces</summary><div class="table-wrap"><table><thead><tr><th scope="col">Objectif</th><th scope="col">En ligne</th>' +
    '<th scope="col">Sur papier</th><th scope="col">Autoévaluation</th></tr></thead><tbody>' + rowsFor(imported, codes, true) + '</tbody></table></div></details>' +
    '<button id="print-plan" type="button" class="secondary">Imprimer le plan</button>';
  byId('print-plan').addEventListener('click', () => window.print());
  byId('plan-title').focus();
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
  if (event.target.name !== 'answer') return;
  answers[current] = event.target.value;
  updateQuizSelection();
});
byId('exercise').addEventListener('click', event => {
  const arc = event.target.closest('[data-arc]');
  if (arc) toggleArc(arc);
  if (event.target.id === 'clear-arcs') {
    answers[current] = '';
    updateQuizSelection();
  }
});
byId('exercise').addEventListener('keydown', event => {
  if (!event.target.matches('[data-arc]') || ![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  toggleArc(event.target);
});
byId('previous').addEventListener('click', () => renderQuiz(current - 1));
byId('question').addEventListener('submit', event => {
  event.preventDefault();
  if (current === questions.length - 1) renderSelf();
  else renderQuiz(current + 1);
});
byId('go-self').addEventListener('click', renderSelf);
byId('back-quiz').addEventListener('click', () => renderQuiz(current));
byId('self-form').addEventListener('change', event => { self[event.target.dataset.code] = event.target.value; });
byId('self-form').addEventListener('submit', event => { event.preventDefault(); renderReport(); });
byId('open-plan').addEventListener('click', () => show('teacher', 'teacher-title'));
byId('teacher-home').addEventListener('click', () => show('intro', 'intro-title'));
byId('import').addEventListener('change', async event => {
  const revision = ++importRevision;
  imported = null;
  codes.forEach(code => delete paper[code]);
  for (const id of ['import-review', 'plan']) byId(id).innerHTML = '';
  byId('teacher-form').hidden = true;
  try {
    const file = event.target.files[0];
    const data = file && file.size < 16000 ? JSON.parse(await file.text()) : null;
    if (revision !== importRevision) return;
    if (!validImport(data)) throw new Error('Bilan non reconnu');
    imported = data;
    byId('import-status').textContent = 'Bilan chargé · Élève ' + data.studentNumber;
    byId('import-review').innerHTML = questionDetails(imported, true);
    renderPaper();
  } catch {
    if (revision === importRevision) byId('import-status').textContent = 'Choisissez le fichier de bilan téléchargé par l’élève.';
  }
});
byId('teacher-form').addEventListener('change', event => { paper[event.target.dataset.code] = event.target.value; });
byId('teacher-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!imported) return;
  if (!codes.some(code => paper[code])) {
    byId('plan').textContent = 'Ajoutez une observation du cahier, des fiches de L6 ou de l’écrit pour croiser les traces.';
    return;
  }
  renderPlan();
});
