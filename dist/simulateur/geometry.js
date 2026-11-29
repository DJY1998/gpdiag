const TAU = Math.PI * 2;
const toRad = degrees => degrees * Math.PI / 180;
const normalise = angle => ((angle % TAU) + TAU) % TAU;
const clockwise = (from, to) => normalise(to - from);

class CircleSimulator {
  constructor(mount, options = {}) {
    this.mount = mount;
    this.center = { x: 360, y: 320 };
    this.radius = 238;
    this.angles = {
      A: toRad(options.A ?? 210),
      B: toRad(options.B ?? 330),
      S: toRad(options.S ?? 90)
    };
    this.valuesVisible = false;
    this.build();
    this.bind();
    this.setValuesVisible(false);
  }

  build() {
    this.mount.innerHTML = `
      <svg class="geometry" viewBox="0 0 720 640" role="img" aria-label="Cercle de centre O avec les points mobiles A, B et S">
        <circle class="geometry-halo" cx="360" cy="320" r="270"></circle>
        <circle class="geometry-circle" cx="360" cy="320" r="238"></circle>
        <g data-ref="angleDrawing">
          <path class="arc-intercepted" data-ref="arc"></path>
          <path class="sector sector-beta" data-ref="betaSector"></path>
          <path class="sector sector-alpha" data-ref="alphaSector"></path>
          <g class="rays">
            <line data-ref="oa"></line><line data-ref="ob"></line>
            <line data-ref="sa"></line><line data-ref="sb"></line>
          </g>
        </g>
        <g class="center-point"><circle cx="360" cy="320" r="7"></circle><text x="378" y="312">O</text></g>
        <g data-ref="angleLabels">
          <g class="angle-chip chip-beta" data-ref="betaChip"><rect x="-55" y="-21" width="110" height="42" rx="21"></rect><text text-anchor="middle" dominant-baseline="central">β</text></g>
          <g class="angle-chip chip-alpha" data-ref="alphaChip"><rect x="-55" y="-21" width="110" height="42" rx="21"></rect><text text-anchor="middle" dominant-baseline="central">α</text></g>
        </g>
        ${['A', 'B', 'S'].map(key => `
          <g class="sim-point point-${key.toLowerCase()}" data-point="${key}" role="button" tabindex="0" aria-label="Déplacer le point ${key}">
            <circle class="point-target" r="36"></circle><circle class="point-dot" r="12"></circle><text>${key}</text>
          </g>`).join('')}
      </svg>
      <div class="measure-strip" data-ref="measureStrip" aria-live="polite">
        <span><i class="alpha-dot"></i>Angle inscrit <b data-ref="alphaMeasure">α = <output data-ref="alphaValue">—</output></b></span>
        <span><i class="beta-dot"></i>Angle au centre correspondant <b data-ref="betaMeasure">β = <output data-ref="betaValue">—</output></b></span>
      </div>`;
    this.svg = this.mount.querySelector('svg');
    this.refs = Object.fromEntries([...this.mount.querySelectorAll('[data-ref]')].map(el => [el.dataset.ref, el]));
    this.points = Object.fromEntries([...this.mount.querySelectorAll('[data-point]')].map(el => [el.dataset.point, el]));
  }

  bind() {
    for (const [key, element] of Object.entries(this.points)) {
      element.addEventListener('pointerdown', event => {
        element.setPointerCapture(event.pointerId);
        this.moveFromPointer(key, event);
      });
      element.addEventListener('pointermove', event => {
        if (element.hasPointerCapture(event.pointerId)) this.moveFromPointer(key, event);
      });
      element.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const delta = (event.key === 'ArrowRight' || event.key === 'ArrowDown') ? toRad(2) : toRad(-2);
        let candidate = this.angles[key] + delta;
        const others = Object.keys(this.angles).filter(other => other !== key);
        // Skip positions where two point handles would overlap.
        while (others.some(other => this.angularGap(candidate, this.angles[other]) < toRad(7))) {
          candidate += delta;
        }
        this.trySetAngle(key, candidate);
      });
    }
  }

  moveFromPointer(key, event) {
    const point = this.svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(this.svg.getScreenCTM().inverse());
    this.trySetAngle(key, Math.atan2(local.y - this.center.y, local.x - this.center.x));
  }

  trySetAngle(key, candidate) {
    candidate = normalise(candidate);
    const others = Object.keys(this.angles).filter(other => other !== key);
    if (others.some(other => this.angularGap(candidate, this.angles[other]) < toRad(7))) return;
    this.angles[key] = candidate;
    this.update();
  }

  angularGap(a, b) {
    const gap = clockwise(a, b);
    return Math.min(gap, TAU - gap);
  }

  pointAt(angle, radius = this.radius) {
    return {
      x: this.center.x + Math.cos(angle) * radius,
      y: this.center.y + Math.sin(angle) * radius
    };
  }

  interceptedArc() {
    const aToB = clockwise(this.angles.A, this.angles.B);
    const sOnAtoB = clockwise(this.angles.A, this.angles.S) < aToB;
    return sOnAtoB
      ? { start: this.angles.B, size: clockwise(this.angles.B, this.angles.A) }
      : { start: this.angles.A, size: aToB };
  }

  arcPath(start, size, radius) {
    const p1 = this.pointAt(start, radius);
    const p2 = this.pointAt(start + size, radius);
    return `M ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${size > Math.PI ? 1 : 0} 1 ${p2.x} ${p2.y}`;
  }

  sectorPath(origin, start, size, radius) {
    const p1 = { x: origin.x + Math.cos(start) * radius, y: origin.y + Math.sin(start) * radius };
    const p2 = { x: origin.x + Math.cos(start + size) * radius, y: origin.y + Math.sin(start + size) * radius };
    return `M ${origin.x} ${origin.y} L ${p1.x} ${p1.y} A ${radius} ${radius} 0 ${size > Math.PI ? 1 : 0} 1 ${p2.x} ${p2.y} Z`;
  }

  setLine(line, p1, p2) {
    line.setAttribute('x1', p1.x);
    line.setAttribute('y1', p1.y);
    line.setAttribute('x2', p2.x);
    line.setAttribute('y2', p2.y);
  }

  update() {
    const points = Object.fromEntries(Object.entries(this.angles).map(([key, angle]) => [key, this.pointAt(angle)]));
    for (const key of ['A', 'B', 'S']) {
      const element = this.points[key];
      element.setAttribute('transform', `translate(${points[key].x} ${points[key].y})`);
      const outside = this.pointAt(this.angles[key], this.radius + 32);
      const label = element.querySelector('text');
      label.setAttribute('x', outside.x - points[key].x);
      label.setAttribute('y', outside.y - points[key].y + 7);
      label.setAttribute('text-anchor', 'middle');
    }

    this.setLine(this.refs.oa, this.center, points.A);
    this.setLine(this.refs.ob, this.center, points.B);
    this.setLine(this.refs.sa, points.S, points.A);
    this.setLine(this.refs.sb, points.S, points.B);

    const arc = this.interceptedArc();
    this.refs.arc.setAttribute('d', this.arcPath(arc.start, arc.size, this.radius));
    this.refs.betaSector.setAttribute('d', this.sectorPath(this.center, arc.start, arc.size, 72));

    const directionSA = Math.atan2(points.A.y - points.S.y, points.A.x - points.S.x);
    const directionSB = Math.atan2(points.B.y - points.S.y, points.B.x - points.S.x);
    let alphaSize = clockwise(directionSA, directionSB);
    let alphaStart = directionSA;
    if (alphaSize > Math.PI) {
      alphaSize = TAU - alphaSize;
      alphaStart = directionSB;
    }
    this.refs.alphaSector.setAttribute('d', this.sectorPath(points.S, alphaStart, alphaSize, 55));

    const alpha = alphaSize * 180 / Math.PI;
    const beta = arc.size * 180 / Math.PI;
    this.refs.alphaValue.textContent = this.format(alpha);
    this.refs.betaValue.textContent = this.format(beta);
    this.refs.alphaChip.querySelector('text').textContent = this.valuesVisible ? `α ${this.format(alpha)}` : 'α';
    this.refs.betaChip.querySelector('text').textContent = this.valuesVisible ? `β ${this.format(beta)}` : 'β';

    const alphaMid = alphaStart + alphaSize / 2;
    this.refs.alphaChip.setAttribute('transform', `translate(${points.S.x + Math.cos(alphaMid) * 84} ${points.S.y + Math.sin(alphaMid) * 84})`);
    const betaMid = arc.start + arc.size / 2;
    const betaLabel = this.pointAt(betaMid, 106);
    this.refs.betaChip.setAttribute('transform', `translate(${betaLabel.x} ${betaLabel.y})`);
  }

  format(value) {
    return `${value.toLocaleString('fr-CH', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`;
  }

  setValuesVisible(visible) {
    this.valuesVisible = visible;
    this.refs.alphaMeasure.hidden = !visible;
    this.refs.betaMeasure.hidden = !visible;
    this.update();
  }

  reset() {
    this.angles = { A: toRad(210), B: toRad(330), S: toRad(90) };
    this.setValuesVisible(false);
  }
}
