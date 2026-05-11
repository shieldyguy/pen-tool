export function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function nearAnchor(point, anchors, threshold) {
  for (let i = 0; i < anchors.length; i++) {
    if (dist(point, anchors[i]) <= threshold) return i;
  }
  return -1;
}

export function inCloseZone(point, firstAnchor, threshold, anchorCount) {
  if (!firstAnchor || anchorCount < 3) return false;
  return dist(point, firstAnchor) <= threshold;
}

export function nearHandle(point, anchors, threshold) {
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (a.handleOut && dist(point, a.handleOut) <= threshold) {
      return { anchorIndex: i, side: "out" };
    }
    if (a.handleIn && dist(point, a.handleIn) <= threshold) {
      return { anchorIndex: i, side: "in" };
    }
  }
  return null;
}

function lerp(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function cubicAt(P0, P1, P2, P3, t) {
  const Q0 = lerp(P0, P1, t);
  const Q1 = lerp(P1, P2, t);
  const Q2 = lerp(P2, P3, t);
  const R0 = lerp(Q0, Q1, t);
  const R1 = lerp(Q1, Q2, t);
  return lerp(R0, R1, t);
}

export function nearestOnSegment(from, to, q, samples = 30) {
  const isCurve = !!(from.handleOut || to.handleIn);

  if (!isCurve) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) {
      const pt = { x: from.x, y: from.y };
      return { t: 0, point: pt, distance: dist(q, pt) };
    }
    let t = ((q.x - from.x) * dx + (q.y - from.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const pt = { x: from.x + dx * t, y: from.y + dy * t };
    return { t, point: pt, distance: dist(q, pt) };
  }

  const P0 = { x: from.x, y: from.y };
  const P1 = from.handleOut ?? P0;
  const P2 = to.handleIn ?? { x: to.x, y: to.y };
  const P3 = { x: to.x, y: to.y };

  let bestT = 0;
  let bestPt = P0;
  let bestDist = Infinity;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const pt = cubicAt(P0, P1, P2, P3, t);
    const d = dist(q, pt);
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
      bestPt = pt;
    }
  }

  let range = 1 / samples;
  for (let iter = 0; iter < 6; iter++) {
    range /= 2;
    for (const t of [bestT - range, bestT + range]) {
      if (t < 0 || t > 1) continue;
      const pt = cubicAt(P0, P1, P2, P3, t);
      const d = dist(q, pt);
      if (d < bestDist) {
        bestDist = d;
        bestT = t;
        bestPt = pt;
      }
    }
  }

  return { t: bestT, point: bestPt, distance: bestDist };
}

export function findNearestSegment(query, model, threshold) {
  const N = model.points.length;
  if (N < 2) return null;
  const segCount = model.closed ? N : N - 1;
  let best = null;
  for (let i = 0; i < segCount; i++) {
    const from = model.points[i];
    const to = model.points[(i + 1) % N];
    const r = nearestOnSegment(from, to, query);
    if (r.distance <= threshold && (!best || r.distance < best.distance)) {
      best = { segmentIndex: i, ...r };
    }
  }
  return best;
}

export function isSmoothPoint(anchor, epsilon = 0.5) {
  if (!anchor.handleIn || !anchor.handleOut) return false;
  const mx = 2 * anchor.x - anchor.handleIn.x;
  const my = 2 * anchor.y - anchor.handleIn.y;
  return (
    Math.abs(mx - anchor.handleOut.x) < epsilon &&
    Math.abs(my - anchor.handleOut.y) < epsilon
  );
}
