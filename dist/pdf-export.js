/* PDF export: original LaTeX recto/verso plus teacher annotations. */
'use strict';
(function (scope) {
  function wrap(text, font, size, width) {
    return text.replace(/\r\n?/g, '\n').split('\n').flatMap(paragraph => {
      if (!paragraph) return [''];
      const lines = []; let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
        if (line) { lines.push(line); line = ''; }
        for (const ch of word) {
          if (line && font.widthOfTextAtSize(line + ch, size) > width) { lines.push(line); line = ''; }
          line += ch;
        }
      }
      if (line) lines.push(line);
      return lines;
    });
  }
  async function createStudentSheet({studentNumber, assessments, comment, demo = false, loadAsset}) {
    if (!scope.PDFLib || !scope.fontkit) throw new Error('Les outils PDF ne sont pas disponibles. Rechargez la page.');
    if (!/^\d{1,3}$/.test(studentNumber)) throw new Error('Numéro élève non reconnu.');
    const load = loadAsset || (async name => {
      const res = await fetch('assets/' + name);
      if (!res.ok) throw new Error('Le modèle PDF est indisponible. Réessayez après avoir rechargé la page.');
      return new Uint8Array(await res.arrayBuffer());
    });
    const [template, fontBytes, layoutBytes] = await Promise.all([
      load('fiche-individuelle-modele.pdf'), load('HelveticaNeueLight.ttf'), load('fiche-layout.json')
    ]);
    const layout = JSON.parse(new TextDecoder().decode(layoutBytes));
    const pdf = await scope.PDFLib.PDFDocument.load(template);
    pdf.registerFontkit(scope.fontkit);
    const font = await pdf.embedFont(fontBytes, {subset: true});
    const page = pdf.getPages()[0];
    const color = scope.PDFLib.rgb(.13, .13, .13);
    page.drawText((demo ? 'Élève fictif ' : 'Élève ') + studentNumber, {x: 100, y: layout.height - 100, font, size: 10, color});
    for (const row of layout.rows) {
      const state = assessments[row.code];
      const label = {acquired: 'R', practice: 'A', confirm: '?', unobserved: '—'}[state];
      if (!label) throw new Error('Diagnostic manquant pour ' + row.code + '.');
      const [x0,y0,x1,y1] = row.rect;
      page.drawText(label, {x: (x0+x1)/2 - font.widthOfTextAtSize(label, 10)/2,
        y: layout.height - (y0+y1)/2 - 3.4, font, size: 10, color});
    }
    const text = String(comment || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
    let size = 11, lines;
    do { lines = wrap(text, font, size, layout.comment.width); if (lines.length*size*1.25 <= layout.comment.bottom-layout.comment.top) break; size -= .5; } while (size >= 9);
    if (size < 9) throw new Error('Le commentaire est trop long pour le cadre. Raccourcissez-le avant de télécharger la fiche.');
    for (const [index,line] of lines.entries()) {
      if (line) page.drawText(line, {x:layout.comment.x, y:layout.height-layout.comment.top-size-index*size*1.25, font,size,color});
    }
    pdf.setTitle('Fiche individuelle — élève ' + studentNumber + (demo ? ' — exemple fictif' : ''));
    pdf.setSubject('Diagnostic et ressources de remédiation — figures géométriques planes');
    return pdf.save();
  }
  scope.StudentSheet = {create: createStudentSheet};
})(globalThis);
