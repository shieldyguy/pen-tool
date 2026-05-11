const fmt = (n) => {
  if (Number.isInteger(n)) return n.toString();
  return (+n.toFixed(2)).toString();
};

export class PathModel {
  constructor() {
    this.points = [];
    this.closed = false;
  }

  get length() {
    return this.points.length;
  }

  get isEmpty() {
    return this.points.length === 0;
  }

  get first() {
    return this.points[0] ?? null;
  }

  get last() {
    return this.points[this.points.length - 1] ?? null;
  }

  add({ x, y, handleIn = null, handleOut = null }) {
    this.points.push({
      x,
      y,
      handleIn: handleIn ? { x: handleIn.x, y: handleIn.y } : null,
      handleOut: handleOut ? { x: handleOut.x, y: handleOut.y } : null,
    });
    return this.points.length - 1;
  }

  removeLast() {
    return this.points.pop() ?? null;
  }

  setSymmetricHandles(index, dragPoint) {
    const p = this.points[index];
    const dx = dragPoint.x - p.x;
    const dy = dragPoint.y - p.y;
    p.handleOut = { x: p.x + dx, y: p.y + dy };
    p.handleIn = { x: p.x - dx, y: p.y - dy };
  }

  setHandleOut(index, h) {
    this.points[index].handleOut = h ? { x: h.x, y: h.y } : null;
  }

  setHandleIn(index, h) {
    this.points[index].handleIn = h ? { x: h.x, y: h.y } : null;
  }

  close() {
    if (this.points.length < 3) return false;
    this.closed = true;
    return true;
  }

  removeAt(index) {
    if (index < 0 || index >= this.points.length) return false;
    this.points.splice(index, 1);
    if (this.points.length < 2) this.closed = false;
    return true;
  }

  splitSegmentAt(segmentIndex, t) {
    const N = this.points.length;
    const from = this.points[segmentIndex];
    const to = this.points[(segmentIndex + 1) % N];

    const wasStraight = !from.handleOut && !to.handleIn;
    const P0 = { x: from.x, y: from.y };
    const P1 = from.handleOut ? { ...from.handleOut } : { x: from.x, y: from.y };
    const P2 = to.handleIn ? { ...to.handleIn } : { x: to.x, y: to.y };
    const P3 = { x: to.x, y: to.y };

    const Q0 = lerp(P0, P1, t);
    const Q1 = lerp(P1, P2, t);
    const Q2 = lerp(P2, P3, t);
    const R0 = lerp(Q0, Q1, t);
    const R1 = lerp(Q1, Q2, t);
    const S = lerp(R0, R1, t);

    const newPoint = {
      x: S.x,
      y: S.y,
      handleIn: wasStraight ? null : { x: R0.x, y: R0.y },
      handleOut: wasStraight ? null : { x: R1.x, y: R1.y },
    };

    if (!wasStraight) {
      from.handleOut = { x: Q0.x, y: Q0.y };
      to.handleIn = { x: Q2.x, y: Q2.y };
    }

    this.points.splice(segmentIndex + 1, 0, newPoint);
    return segmentIndex + 1;
  }

  isSmoothAt(index) {
    const a = this.points[index];
    if (!a || !a.handleIn || !a.handleOut) return false;
    const mx = 2 * a.x - a.handleIn.x;
    const my = 2 * a.y - a.handleIn.y;
    return Math.abs(mx - a.handleOut.x) < 0.5 && Math.abs(my - a.handleOut.y) < 0.5;
  }

  toggleSmoothAt(index) {
    const a = this.points[index];
    if (!a) return null;

    if (this.isSmoothAt(index)) {
      a.handleIn = null;
      a.handleOut = null;
      return "corner";
    }

    const N = this.points.length;
    const prev = this.closed
      ? this.points[(index - 1 + N) % N]
      : index > 0
        ? this.points[index - 1]
        : null;
    const next = this.closed
      ? this.points[(index + 1) % N]
      : index < N - 1
        ? this.points[index + 1]
        : null;

    let dx, dy;
    if (prev && next) {
      dx = next.x - prev.x;
      dy = next.y - prev.y;
    } else if (next) {
      dx = next.x - a.x;
      dy = next.y - a.y;
    } else if (prev) {
      dx = a.x - prev.x;
      dy = a.y - prev.y;
    } else {
      return "corner";
    }

    const len = Math.hypot(dx, dy);
    if (len === 0) return "corner";

    let avg = 0;
    let count = 0;
    if (prev) {
      avg += Math.hypot(a.x - prev.x, a.y - prev.y);
      count++;
    }
    if (next) {
      avg += Math.hypot(next.x - a.x, next.y - a.y);
      count++;
    }
    const handleLen = (count > 0 ? avg / count : len) / 3;

    const ux = (dx / len) * handleLen;
    const uy = (dy / len) * handleLen;
    a.handleIn = { x: a.x - ux, y: a.y - uy };
    a.handleOut = { x: a.x + ux, y: a.y + uy };
    return "smooth";
  }

  clear() {
    this.points = [];
    this.closed = false;
  }

  snapshot() {
    return {
      d: this.toDString(),
      closed: this.closed,
      points: this.points.map((p) => ({
        x: p.x,
        y: p.y,
        handleIn: p.handleIn ? { x: p.handleIn.x, y: p.handleIn.y } : null,
        handleOut: p.handleOut ? { x: p.handleOut.x, y: p.handleOut.y } : null,
      })),
    };
  }

  toDString({ previewTo = null } = {}) {
    if (this.points.length === 0) return "";

    const parts = [];
    const p0 = this.points[0];
    parts.push(`M ${fmt(p0.x)} ${fmt(p0.y)}`);

    for (let i = 1; i < this.points.length; i++) {
      parts.push(segment(this.points[i - 1], this.points[i]));
    }

    if (this.closed) {
      parts.push(segment(this.last, this.first));
      parts.push("Z");
    } else if (previewTo) {
      parts.push(segment(this.last, { x: previewTo.x, y: previewTo.y, handleIn: null, handleOut: null }));
    }

    return parts.join(" ");
  }
}

function lerp(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function segment(from, to) {
  if (!from.handleOut && !to.handleIn) {
    return `L ${fmt(to.x)} ${fmt(to.y)}`;
  }
  const h1 = from.handleOut ?? from;
  const h2 = to.handleIn ?? to;
  return `C ${fmt(h1.x)} ${fmt(h1.y)} ${fmt(h2.x)} ${fmt(h2.y)} ${fmt(to.x)} ${fmt(to.y)}`;
}
