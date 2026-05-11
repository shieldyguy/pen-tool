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

function segment(from, to) {
  if (!from.handleOut && !to.handleIn) {
    return `L ${fmt(to.x)} ${fmt(to.y)}`;
  }
  const h1 = from.handleOut ?? from;
  const h2 = to.handleIn ?? to;
  return `C ${fmt(h1.x)} ${fmt(h1.y)} ${fmt(h2.x)} ${fmt(h2.y)} ${fmt(to.x)} ${fmt(to.y)}`;
}
