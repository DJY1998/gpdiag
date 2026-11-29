'use strict';

const angleName = points => '<span class="angle-name" aria-label="angle ' + points.split('').join(' ') + '">' + points + '</span>';
const position = (cx, cy, radius, degrees) => {
  const radians = degrees * Math.PI / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
};
const pair = point => point.map(value => value.toFixed(2)).join(' ');
const line = (a, b, cls = 'drawing') => '<path class="' + cls + '" d="M' + pair(a) + 'L' + pair(b) + '"/>';
const label = (value, [x, y], cls = 'label') =>
  '<text class="' + cls + '" x="' + x + '" y="' + y + '">' + value + '</text>';
const diagram = (title, content, interactive = false) =>
  '<svg viewBox="0 0 440 288" class="geometry" role="' + (interactive ? 'group' : 'img') +
  '" aria-label="' + title + '">' + content + '</svg>';

function arcPath(cx, cy, radius, start, end) {
  const length = end - start;
  return 'M' + pair(position(cx, cy, radius, start)) + ' A' + radius + ' ' + radius +
    ' 0 ' + (Math.abs(length) > 180 ? 1 : 0) + ' ' + (length > 0 ? 1 : 0) + ' ' +
    pair(position(cx, cy, radius, end));
}

function circularFigure(vertices, triangles, { center = false, diameter, selection = false } = {}) {
  const cx = 220, cy = 144, radius = 96;
  const point = name => position(cx, cy, radius, vertices[name]);
  const markedAngle = ([a, s, b], emphasis) => {
    const [ox, oy] = point(s);
    const direction = p => {
      const [x, y] = point(p);
      return Math.atan2(y - oy, x - ox) * 180 / Math.PI;
    };
    const start = direction(a);
    const end = start + ((direction(b) - start + 540) % 360 - 180);
    return line(point(a), point(s), emphasis ? 'drawing angle-emphasis' : 'drawing secondary-line') +
      line(point(s), point(b), emphasis ? 'drawing angle-emphasis' : 'drawing secondary-line') +
      '<path class="' + (emphasis ? 'angle-mark' : 'secondary-mark') + '" d="' +
      arcPath(ox, oy, 19, start, end) + '"/>';
  };
  const selectedOutline = (d, value, accessibleName) =>
    '<path class="arc-target" data-arc="' + value + '" d="' + d + '" role="button" tabindex="0" aria-label="' +
    accessibleName + '" aria-pressed="false"/>' + '<path class="arc-highlight" d="' + d + '"/>';
  let picture = '<circle class="drawing" cx="' + cx + '" cy="' + cy + '" r="' + radius + '"/>';
  if (diameter) picture += line(point(diameter[0]), point(diameter[1]));
  if (center) {
    const [a, , b] = triangles[0];
    picture += line([cx, cy], point(a), 'drawing construction') + line([cx, cy], point(b), 'drawing construction');
    picture += '<circle class="dot" cx="' + cx + '" cy="' + cy + '" r="2.6"/>' + label('O', [cx, cy + 17]);
  }
  picture += triangles.slice(1).map(t => markedAngle(t, false)).join('') + markedAngle(triangles[0], true);
  for (const [name, degrees] of Object.entries(vertices)) {
    const [x, y] = point(name);
    picture += '<circle class="dot" cx="' + x + '" cy="' + y + '" r="2.7"/>' +
      label(name, position(cx, cy, radius + 17, degrees));
  }
  if (selection) {
    const ordered = Object.keys(vertices).sort((a, b) => vertices[a] - vertices[b]);
    for (const [index, name] of ordered.entries()) {
      const next = ordered[(index + 1) % ordered.length];
      const lastAngle = vertices[next] + (index === ordered.length - 1 ? 360 : 0);
      picture += selectedOutline(arcPath(cx, cy, radius, vertices[name], lastAngle),
        name + next, 'Portion de ' + name + ' à ' + next + ' dans le sens des aiguilles d’une montre');
    }
  }
  return diagram('Cercle et angles inscrits. L’angle ' + triangles[0] + ' est mis en évidence. Points placés sur le cercle : ' +
    Object.keys(vertices).join(', ') + '.', picture, selection);
}

function linePair(rotation, marked) {
  const cx = 220, cy = 144, theta = rotation * Math.PI / 180;
  const turn = ([x, y]) => [cx + x * Math.cos(theta) - y * Math.sin(theta), cy + x * Math.sin(theta) + y * Math.cos(theta)];
  const intersections = [[-36, -42], [36, 42]];
  let picture = '';
  for (const y of [-42, 42]) picture += line(turn([-125, y]), turn([125, y]));
  picture += line(turn([-88, -102.67]), turn([88, 102.67]));
  const bounds = [[-180, -130.6], [-130.6, 0], [0, 49.4], [49.4, 180]];
  for (const [intersection, sector, name] of marked) {
    const [x, y] = turn(intersections[intersection]);
    const [start, end] = bounds[sector];
    picture += '<path class="angle-mark" d="' + arcPath(x, y, 20, start + rotation, end + rotation) + '"/>' +
      label(name, position(x, y, 39, (start + end) / 2 + rotation), 'label angle-text');
  }
  return diagram('Deux droites parallèles et leur sécante. Les angles α et β sont repérés.', picture);
}

function rightTriangle(vertices, angleVertex) {
  const [x, y] = vertices[angleVertex];
  const ends = Object.keys(vertices).filter(name => name !== angleVertex);
  const step = key => {
    const [tx, ty] = vertices[key];
    const scale = 13 / Math.hypot(tx - x, ty - y);
    return [(tx - x) * scale, (ty - y) * scale];
  };
  const [a, b] = ends.map(step);
  const corner = 'M' + pair([x + a[0], y + a[1]]) + ' L' + pair([x + a[0] + b[0], y + a[1] + b[1]]) + ' L' + pair([x + b[0], y + b[1]]);
  const center = Object.values(vertices).reduce(([sx, sy], [vx, vy]) => [sx + vx / 3, sy + vy / 3], [0, 0]);
  const names = Object.entries(vertices).map(([name, [vx, vy]]) => {
    const distance = Math.hypot(vx - center[0], vy - center[1]);
    return label(name, [vx + 16 * (vx - center[0]) / distance, vy + 16 * (vy - center[1]) / distance]);
  }).join('');
  return diagram('Triangle rectangle en ' + angleVertex + '.', line(vertices[ends[0]], vertices[ends[1]]) +
    line([x, y], vertices[ends[0]]) + line([x, y], vertices[ends[1]]) +
    '<path class="angle-mark" d="' + corner + '"/>' + names);
}

function choice(id, code, title, prompt, figure, options, answer, explanation, feedback = {}) {
  return { id, code, title, prompt, figure, options, answer: String(answer), explanation, feedback };
}

function arcQuestion(id, vertices, target, other, answer, explanation) {
  return { id, code: 'O5-D', title: 'Arc intercepté', type: 'arc',
    prompt: 'Sélectionne l’arc intercepté par ' + angleName(target) + '.',
    figure: circularFigure(vertices, [target, other], { selection: true }),
    answer: [...answer].sort().join(','), explanation };
}

const arcFigure = { A: 35, B: 150, C: 205, D: 254, E: 316 };
const secondArcFigure = { K: 268, L: 336, M: 61, N: 127, P: 189 };

const goals = {
  O1: ['Construire un polygone régulier inscrit', 'Refais une construction et contrôle le centre du rapporteur et les rayons de report.', 'QSJ 1 ou ES1 (FE pp. 119 et 121).'],
  O2: ['Calculer avec les propriétés connues', 'Marque les angles de la sous-figure que tu utilises et écris la propriété avec le calcul.', 'QSJ 2–4 ou ES3 (FE pp. 119–122).'],
  'O3-D': ['Nommer des paires d’angles', 'Retrouve les sommets et la position de chaque paire avant de la nommer.', 'ES9, avec une figure dans une autre orientation.'],
  O3: ['Utiliser les angles liés aux droites sécantes', 'Repère les sommets, puis classe la paire d’angles. Vérifie le parallélisme si la propriété l’exige.', 'ES9 (LE p. 193) ou ES17 (FE p. 124).'],
  O4: ['Justifier une propriété géométrique', 'Écris les données, la propriété et la conclusion. Vérifie le sens de la déduction.', 'ES14–16 (LE p. 194 et FE p. 124).'],
  'O5-D': ['Identifier l’arc intercepté', 'Marque les extrémités des cordes et choisis l’arc qui ne contient pas le sommet.', 'ES18 (LE p. 195), en changeant le sommet.'],
  O5: ['Tracer les deux angles et leur arc commun', 'Marque le sommet de l’angle inscrit, puis colorie l’arc AB qui ne le contient pas.', 'ES18 (LE p. 195).'],
  O6: ['Démontrer le cas de base du théorème de l’angle inscrit', 'Dans le triangle formé par deux rayons, lie l’égalité des angles à la base, leur somme et l’angle plat.', 'ES20a ou la figure tournée du cahier de L9.'],
  'O7-D': ['Énoncer le théorème de l’angle inscrit', 'Précise la condition du même arc et indique quelle mesure est le double de l’autre.', 'Énoncé sur une nouvelle figure d’ES19 ou d’ES20.'],
  O7: ['Calculer la mesure d’un angle inscrit ou au centre', 'Colorie le même arc avant de choisir entre le double, la moitié ou des angles isométriques.', 'ES21 ou ES25 (LE p. 196 et FE p. 125).'],
  'O8-D1': ['Énoncer la propriété du cercle de Thalès', 'Pars du diamètre et du sommet sur le cercle. Formule la conclusion sur l’angle inscrit.', 'Énoncé au cahier sur une figure tournée.'],
  'O8-D2': ['Énoncer la réciproque du cercle de Thalès', 'Pars de l’angle droit et repère l’hypoténuse qui sera un diamètre du cercle.', 'Énoncé au cahier sur un autre triangle rectangle.'],
  O8: ['Utiliser le cercle de Thalès ou sa réciproque', 'Repère le diamètre ou l’angle droit donné avant d’écrire la conclusion.', 'ES36 ou ES47 (LE pp. 199 et 201).'],
  O9: ['Construire une tangente à un cercle', 'Marque le point de contact et construis la perpendiculaire au rayon. Garde les traits.', 'ES29 ou FLP 1 (LE p. 198 et FE p. 129).'],
  O10: ['Enchaîner plusieurs déductions dans un problème', 'Choisis d’abord une sous-figure, ajoute le tracé utile et écris deux déductions liées.', 'Exercices de synthèse supplémentaires.'],
  O11a: ['Formuler une conjecture à partir d’observations', 'Écris ce qui semble vrai dans les figures et précise à quelles conditions.', 'Fiche de L6, Explorer le cercle et le diamètre.'],
  O11b: ['Mettre une conjecture à l’épreuve', 'Note la variation, ta prévision, la mesure et ce que tu peux en conclure.', 'Fiche d’essais de L6.'],
  O12: ['Démontrer la propriété du cercle de Thalès', 'Utilise le rayon ajouté pour repérer deux triangles isocèles, puis relie leurs angles à la somme des angles du triangle.', 'Fiche de preuve de L7.']
};

const questions = [
  choice('paires-1', 'O3-D', 'Nommer une paire d’angles', 'Quelle paire forment α et β ?', linePair(-19, [[0, 2, 'α'], [1, 0, 'β']]),
    ['Correspondants', 'Alternes-internes', 'Opposés par le sommet', 'Adjacents'], 1,
    'Les angles sont entre les parallèles et de part et d’autre de la sécante.',
    { 0: 'Alternes-internes confondus avec correspondants.' }),
  arcQuestion('arc-1', arcFigure, 'BCE', 'BAE', ['EA', 'AB'],
    'Le grand arc de B à E qui exclut C passe par A. Il est formé des portions EA et AB.'),
  choice('double-1', 'O7-D', 'Comparer deux angles', 'Pour le même arc AB, quelle relation lie l’angle au centre et l’angle inscrit ' + angleName('ASB') + '?',
    circularFigure({ A: 204, B: 325, S: 55 }, ['ASB'], { center: true }),
    ['L’angle au centre a la moitié de la mesure de l’angle inscrit.', 'Les angles ont la même mesure.', 'L’angle au centre a le double de la mesure de l’angle inscrit.', 'Le rapport dépend de la position de S.'], 2,
    'Sur un même arc, la mesure de l’angle au centre est le double de celle de l’angle inscrit.',
    { 0: 'Rapport de doublement inversé.', 1: 'Le corollaire sur deux angles inscrits est appliqué à un angle au centre.' }),
  choice('thales-1', 'O8-D1', 'Du diamètre à l’angle droit', 'A, B et S sont sur le cercle. [AB] est un diamètre. Quelle conclusion découle du cercle de Thalès ?',
    circularFigure({ A: 199, B: 19, S: 278 }, ['ASB'], { center: true, diameter: 'AB' }),
    ['L’angle en A est droit.', 'L’angle en B est droit.', 'Le triangle est isocèle.', 'L’angle en S est droit.'], 3,
    'L’angle inscrit en S intercepte un demi-cercle dont [AB] est le diamètre.'),
  choice('reciproque-1', 'O8-D2', 'De l’angle droit au cercle', 'Le triangle ABC est rectangle en B. Quel segment est un diamètre du cercle passant par les trois sommets ?',
    rightTriangle({ A: [95, 218], B: [95, 65], C: [325, 65] }, 'B'),
    ['[AC]', '[AB]', '[BC]'], 0,
    'Le diamètre est l’hypoténuse, le côté opposé au sommet où se trouve l’angle droit.',
    { 1: 'Un côté de l’angle droit a été choisi comme diamètre.', 2: 'Un côté de l’angle droit a été choisi comme diamètre.' }),
  choice('paires-2', 'O3-D', 'Nommer une paire d’angles', 'Quelle paire forment α et β ?', linePair(27, [[0, 1, 'α'], [1, 1, 'β']]),
    ['Alternes-internes', 'Adjacents', 'Correspondants', 'Opposés par le sommet'], 2,
    'Aux deux intersections, les angles occupent la même position par rapport à la sécante et aux parallèles.',
    { 0: 'Correspondants confondus avec alternes-internes.' }),
  arcQuestion('arc-2', arcFigure, 'BAE', 'BCE', ['BC', 'CD', 'DE'],
    'L’arc de B à E qui exclut A passe par C puis D. Il est formé des portions BC, CD et DE.'),
  choice('double-2', 'O7-D', 'Repérer la condition du théorème', 'Quelle condition permet de relier la mesure de l’angle inscrit à celle de l’angle au centre par un facteur 2 ?',
    circularFigure({ A: 25, B: 116, C: 210, S: 293 }, ['ASB', 'BSC'], { center: true }),
    ['Les deux angles interceptent le même arc.', 'Les deux angles ont un côté parallèle.', 'L’angle inscrit doit être aigu.', 'L’angle au centre doit être inférieur à 180°.'], 0,
    'Le doublement relie les deux angles associés au même arc, y compris si l’angle au centre est rentrant.',
    { 3: 'Le cas de l’angle au centre rentrant est écarté.' }),
  choice('thales-2', 'O8-D1', 'Vérifier une hypothèse', 'A, B et S sont sur le cercle. La corde [AB] ne passe pas par O. Peut-on conclure avec le cercle de Thalès que l’angle en S est droit ?',
    circularFigure({ A: 204, B: 327, S: 93 }, ['ASB'], { center: true, diameter: 'AB' }),
    ['Oui, car S appartient au cercle.', 'Non, car [AB] n’est pas un diamètre.', 'Oui, car [AB] est une corde.', 'Non, car le triangle n’est pas isocèle.'], 1,
    'Il faut que [AB] soit un diamètre. Être une corde ne suffit pas.',
    { 0: 'Appartenance au cercle utilisée sans vérifier le diamètre.', 2: 'Toute corde est traitée comme un diamètre.' }),
  choice('reciproque-2', 'O8-D2', 'De l’angle droit au cercle', 'Le triangle KLM est rectangle en L. Quel cercle contient nécessairement K, L et M ?',
    rightTriangle({ K: [95, 52], L: [335, 52], M: [335, 220] }, 'L'),
    ['Le cercle de centre L passant par M.', 'Le cercle de diamètre [KL].', 'Le cercle de diamètre [KM].', 'Le cercle de diamètre [LM].'], 2,
    'Les trois sommets appartiennent au cercle dont le diamètre est l’hypoténuse [KM].',
    { 1: 'Un côté de l’angle droit a été choisi comme diamètre.', 3: 'Un côté de l’angle droit a été choisi comme diamètre.' }),
  choice('paires-3', 'O3-D', 'Nommer une paire d’angles', 'Quelle paire forment α et β ?', linePair(57, [[0, 0, 'α'], [0, 2, 'β']]),
    ['Adjacents', 'Alternes-internes', 'Correspondants', 'Opposés par le sommet'], 3,
    'Les angles ont le même sommet et les côtés de l’un prolongent ceux de l’autre.',
    { 0: 'Angles opposés au sommet confondus avec des angles qui partagent un côté.' }),
  arcQuestion('arc-3', secondArcFigure, 'KML', 'KNM', ['KL'],
    'Le sommet M est sur le grand arc KL. L’arc intercepté est la portion KL du côté opposé.'),
  choice('double-3', 'O7-D', 'Comparer deux angles', 'L’angle inscrit ' + angleName('ASB') + ' intercepte le grand arc AB. Quelle relation donne sa mesure ?',
    circularFigure({ A: 217, B: 315, S: 265, T: 87 }, ['ASB', 'ATB'], { center: true }),
    ['La moitié de l’angle au centre associé au petit arc.', 'La moitié de l’angle au centre rentrant associé au grand arc.', 'Le double de l’angle au centre associé au grand arc.', 'La mesure de l’autre angle inscrit représenté.'], 1,
    'Il faut prendre la moitié de la mesure de l’angle au centre qui suit le grand arc intercepté par l’angle en S.',
    { 0: 'Le petit arc est choisi malgré un angle inscrit qui intercepte le grand arc.', 2: 'Rapport de doublement inversé.' }),
  choice('thales-3', 'O8-D1', 'Lire les hypothèses', 'Dans cette figure, [KM] est un diamètre et L appartient au cercle. Quelle affirmation est certaine ?',
    circularFigure({ K: 270, M: 90, L: 158 }, ['KLM'], { center: true, diameter: 'KM' }),
    ['L’angle en L est droit, car il intercepte le diamètre.', 'L’angle en K est droit, car K est sur le cercle.', 'L’angle en M est droit, car O est le milieu de [KM].', 'L’angle en L est droit seulement si KL = LM.'], 0,
    'L’appartenance de L au cercle de diamètre [KM] suffit. Les deux côtés issus de L peuvent avoir des longueurs différentes.',
    { 3: 'La forme particulière d’un triangle rectangle isocèle est prise pour une condition.' }),
  choice('reciproque-3', 'O8-D2', 'De l’angle droit au cercle', 'Le triangle UVW est rectangle en W. Où se trouve le centre du cercle passant par U, V et W ?',
    rightTriangle({ U: [125, 214], V: [325, 64], W: [125, 64] }, 'W'),
    ['En W.', 'Au milieu de [UW].', 'Au milieu de [VW].', 'Au milieu de [UV].'], 3,
    'Le centre du cercle est le milieu de l’hypoténuse [UV].',
    { 1: 'Le centre est placé au milieu d’un côté de l’angle droit.', 2: 'Le centre est placé au milieu d’un côté de l’angle droit.' })
];
