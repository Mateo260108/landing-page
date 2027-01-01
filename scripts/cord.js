/* A cord and the pins that hold it: the thread that runs through "About me". */
const NS = 'http://www.w3.org/2000/svg';

export function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const bezier = (a, b, c, d, t) => {
  const u = 1 - t;
  return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
};
const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;

/* A piece of cord hanging between two points [x, y]. `bow` bends it sideways, for a loose end. */
export function hang(a, b, slack, bow = 0, n = 28) {
  const dx = b[0] - a[0], dy = b[1] - a[1], sag = slack * gap(a, b);
  const c1 = [a[0] + dx * 0.3 + bow, a[1] + dy * 0.3 + sag], c2 = [a[0] + dx * 0.7 - bow, a[1] + dy * 0.7 + sag];
  return Array.from({ length: n + 1 }, (_, i) => bezier(a, c1, c2, b, i / n));
}

/* A smooth line through several points. */
export function through(points, step = 9) {
  /* Direction at each point; weighing the gaps keeps close and distant points equally smooth. */
  const dirs = points.map((p, i) => {
    const a = points[i - 1] ?? p, b = points[i + 1] ?? p, da = gap(a, p), db = gap(p, b);
    if (a === p || b === p) return [(b[0] - a[0]) / gap(a, b), (b[1] - a[1]) / gap(a, b)];
    return [0, 1].map(k => ((p[k] - a[k]) / da * db + (b[k] - p[k]) / db * da) / (da + db));
  });
  const line = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], d = gap(a, b), k = d / 3, n = Math.ceil(d / step);
    const c1 = [a[0] + dirs[i - 1][0] * k, a[1] + dirs[i - 1][1] * k], c2 = [b[0] - dirs[i][0] * k, b[1] - dirs[i][1] * k];
    for (let j = 1; j <= n; j++) line.push(bezier(a, c1, c2, b, j / n));
  }
  return line;
}

/* One plain line. Each end can fade out, so that it goes with the photo it is pinned to. */
let ids = 0;
export function createCord(layer) {
  const id = `cord-${ids++}`, stops = [0, 1].map(offset => svgNode('stop', { offset }));
  const fade = svgNode('linearGradient', { id, gradientUnits: 'userSpaceOnUse' });
  const shade = svgNode('path', { class: 'cord__shade' }), path = svgNode('path', { class: 'cord' });   // its shadow is what shows it over light paper
  fade.append(...stops);
  layer.append(fade, shade, path);
  let last = '';
  /* `t`: how much of it is paid out, from its first point: 0 none, 1 all. `from` and `to`: opacity of its ends. */
  return function draw(line, t, from = 1, to = 1) {
    let d = '';
    if (t > 0 && line && from + to > 0) {
      let left = t >= 1 ? Infinity : t * line.reduce((sum, p, i) => sum + (i ? gap(line[i - 1], p) : 0), 0);
      d = `M${line[0][0].toFixed(1)} ${line[0][1].toFixed(1)}`;
      for (let i = 1; i < line.length && left > 0; i++) {
        const a = line[i - 1], b = line[i], len = gap(a, b), k = Math.min(1, left / len);
        d += `L${(a[0] + (b[0] - a[0]) * k).toFixed(1)} ${(a[1] + (b[1] - a[1]) * k).toFixed(1)}`;
        left -= len;
      }
    }
    const key = d && `${d}${from}${to}`;
    if (key === last) return;
    last = key;
    path.setAttribute('d', d);
    shade.setAttribute('d', d);
    shade.style.opacity = Math.min(from, to);
    if (!d) return;
    const faded = from < 1 || to < 1;
    path.style.stroke = faded ? `url(#${id})` : '';
    if (!faded) return;
    const [a, b] = [line[0], line.at(-1)];
    Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] }).forEach(([k, v]) => fade.setAttribute(k, v.toFixed(1)));
    stops[0].setAttribute('stop-opacity', from.toFixed(3));
    stops[1].setAttribute('stop-opacity', to.toFixed(3));
  };
}

/* A pin seen from the front. */
export function createPin(layer) {
  const g = svgNode('g', { class: 'pin' });
  g.append(
    svgNode('ellipse', { class: 'pin__shade', cx: 2.4, cy: 4, rx: 8.6, ry: 7 }), svgNode('circle', { class: 'pin__head', r: 7.5 }),
    svgNode('circle', { class: 'pin__top', r: 4.4 }), svgNode('circle', { class: 'pin__glint', cx: -2.2, cy: -2.4, r: 1.4 })
  );
  layer.append(g);
  return function place(at, size, opacity = 1) {
    const seen = size > 0.01 && opacity > 0.01;
    g.style.display = seen ? '' : 'none';
    if (!seen) return;
    g.setAttribute('transform', `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) scale(${size.toFixed(3)})`);
    g.setAttribute('opacity', opacity.toFixed(3));
  };
}
