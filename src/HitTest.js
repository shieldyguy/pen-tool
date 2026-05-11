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

export function isSmoothPoint(anchor, epsilon = 0.5) {
  if (!anchor.handleIn || !anchor.handleOut) return false;
  const mx = 2 * anchor.x - anchor.handleIn.x;
  const my = 2 * anchor.y - anchor.handleIn.y;
  return (
    Math.abs(mx - anchor.handleOut.x) < epsilon &&
    Math.abs(my - anchor.handleOut.y) < epsilon
  );
}
