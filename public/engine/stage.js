/*
 * SVG animation stage used by lessons and sandbox scenes.
 * Author: HAMAILI Ahmed-Imad
 */

// A small SVG stage. It draws labelled nodes and animates "packets" travelling
// between them, which is the whole point of the masterclass: you watch a
// message physically move from a publisher to a broker to a subscriber.

const NS = 'http://www.w3.org/2000/svg';
export const CANCEL = Symbol('cancel');

function el(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

export class Stage {
  constructor(svgEl) {
    this.svg = svgEl;
    this.W = 960;
    this.H = 560;
    this.svg.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
    this.alive = () => true; // replaced per chapter so animations can be cut short
    this.reset();
  }

  reset() {
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    this.edgeLayer = el('g');
    this.nodeLayer = el('g');
    this.fxLayer = el('g');
    this.svg.append(this.edgeLayer, this.nodeLayer, this.fxLayer);
    this.nodes = new Map();
  }

  node(id, { x, y, label, sub = '', kind = 'client', w = 156, h = 56 }) {
    const g = el('g', { transform: `translate(${x},${y})`, class: `node ${kind}` });
    g.append(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 11, class: 'node-box' }));
    g.append(el('circle', { cx: -w / 2 + 15, cy: -h / 2 + 15, r: 4, class: 'node-dot' }));
    g.append(el('text', { x: 0, y: sub ? -3 : 5, 'text-anchor': 'middle', class: 'node-label' }, label));
    const s = el('text', { x: 0, y: 16, 'text-anchor': 'middle', class: 'node-sub' }, sub);
    s.dataset.role = 'sub';
    g.append(s);
    this.nodeLayer.append(g);
    this.nodes.set(id, { g, x, y, w, h });
    return id;
  }

  setSub(id, text) {
    const n = this.nodes.get(id);
    if (n) n.g.querySelector('[data-role=sub]').textContent = text;
  }

  badge(id, text, color = 'mqtt') {
    const n = this.nodes.get(id);
    if (!n) return;
    n.g.querySelector('[data-role=badge]')?.remove();
    if (!text) return;
    const w = Math.max(22, 10 + String(text).length * 7);
    const g = el('g', { transform: `translate(${n.w / 2 - 6},${-n.h / 2 - 6})`, class: `badge ${color}` });
    g.dataset.role = 'badge';
    g.append(el('rect', { x: -w, y: -11, width: w, height: 22, rx: 11, class: 'badge-box' }));
    g.append(el('text', { x: -w / 2, y: 5, 'text-anchor': 'middle', class: 'badge-text' }, text));
    n.g.append(g);
  }

  edge(a, b, { dashed = true } = {}) {
    const na = this.nodes.get(a);
    const nb = this.nodes.get(b);
    if (!na || !nb) return;
    this.edgeLayer.append(el('line', {
      x1: na.x, y1: na.y, x2: nb.x, y2: nb.y, class: 'edge' + (dashed ? ' dashed' : ''),
    }));
  }

  flash(id, ok = true) {
    const n = this.nodes.get(id);
    if (!n) return;
    const box = n.g.querySelector('.node-box');
    box.classList.remove('flash', 'flash-bad');
    void box.getBBox();
    box.classList.add(ok ? 'flash' : 'flash-bad');
    setTimeout(() => box.classList.remove('flash', 'flash-bad'), 650);
  }

  // Animate a labelled packet from node a to node b. Resolves when it arrives;
  // rejects with CANCEL if the chapter was navigated away mid-flight.
  packet(a, b, { label = '', color = 'mqtt', duration = 950, drop = false } = {}) {
    const alive = this.alive;
    return new Promise((resolve, reject) => {
      const na = this.nodes.get(a);
      const nb = this.nodes.get(b);
      if (!na || !nb) return resolve();

      const g = el('g', { class: `packet ${color}` });
      const pw = Math.max(30, 16 + String(label).length * 7.5);
      g.append(el('rect', { x: -pw / 2, y: -12, width: pw, height: 24, rx: 12, class: 'packet-box' }));
      if (label !== '') g.append(el('text', { x: 0, y: 5, 'text-anchor': 'middle', class: 'packet-label' }, label));
      this.fxLayer.append(g);

      const start = performance.now();
      const ease = (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t);
      const stop = drop ? 0.62 : 1; // a dropped packet fades partway

      const tick = (now) => {
        if (!alive()) { g.remove(); return reject(CANCEL); }
        const t = Math.min(stop, (now - start) / duration);
        const e = ease(t / stop);
        g.setAttribute('transform', `translate(${na.x + (nb.x - na.x) * e},${na.y + (nb.y - na.y) * e})`);
        if (t < stop) {
          requestAnimationFrame(tick);
        } else if (drop) {
          g.classList.add('fade');
          setTimeout(() => g.remove(), 350);
          resolve();
        } else {
          g.remove();
          this.flash(b);
          resolve();
        }
      };
      requestAnimationFrame(tick);
    });
  }
}
