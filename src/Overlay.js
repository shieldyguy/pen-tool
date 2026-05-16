const NS = "http://www.w3.org/2000/svg";

// Stroke widths (target screen pixels). All strokes are scaled into viewBox
// units in render() so they remain a constant screen-pixel size regardless
// of CSS transforms on ancestor elements (which `vector-effect:
// non-scaling-stroke` does not reliably handle in all browsers).
const PATH_STROKE_PX = 1.5;
const ANCHOR_STROKE_PX = 1;
const HANDLE_STROKE_PX = 1;
const HANDLE_LINE_PX = 1;
const CLOSE_HINT_PX = 1;
const MODE_RING_PX = 1;

export class Overlay {
  constructor(parent, viewBox) {
    this.viewBox = viewBox;

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${viewBox[0]} ${viewBox[1]}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.classList.add("pentool-overlay");
    Object.assign(svg.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "auto",
      cursor: "crosshair",
      userSelect: "none",
      touchAction: "none",
      overflow: "visible",
    });
    this.svg = svg;

    this.pathEl = elt("path", {});
    this.pathEl.style.fill = "none";
    this.pathEl.style.stroke = "var(--pt-path-stroke, #ffffff)";
    this.pathEl.style.pointerEvents = "none";
    svg.appendChild(this.pathEl);

    this.handlesG = elt("g");
    this.handlesG.style.pointerEvents = "none";
    svg.appendChild(this.handlesG);

    this.anchorsG = elt("g");
    this.anchorsG.style.pointerEvents = "none";
    svg.appendChild(this.anchorsG);

    this.modeMarker = elt("g");
    this.modeMarker.style.pointerEvents = "none";
    svg.appendChild(this.modeMarker);

    this.closeHint = elt("circle", { r: "0" });
    this.closeHint.style.fill = "none";
    this.closeHint.style.stroke = "var(--pt-close-hint, #ffffff)";
    this.closeHint.style.pointerEvents = "none";
    this.closeHint.style.display = "none";
    svg.appendChild(this.closeHint);

    parent.appendChild(svg);
  }

  setViewBox(viewBox) {
    this.viewBox = viewBox;
    this.svg.setAttribute("viewBox", `0 0 ${viewBox[0]} ${viewBox[1]}`);
  }

  render({ model, previewTo, closeHinted, scale, mode, cursor, hovered }) {
    const anchorR = 3 / scale;
    const handleR = 2.5 / scale;
    const hoverScale = 1.5;
    const sw = (px) => px / scale;

    if (model.isEmpty) {
      this.pathEl.removeAttribute("d");
    } else {
      this.pathEl.setAttribute("d", model.toDString({ previewTo }));
    }
    this.pathEl.setAttribute("stroke-width", sw(PATH_STROKE_PX));

    clear(this.anchorsG);
    for (let i = 0; i < model.points.length; i++) {
      const p = model.points[i];
      const isHovered =
        hovered && hovered.kind === "anchor" && hovered.index === i;
      const c = elt("circle", {
        cx: p.x,
        cy: p.y,
        r: isHovered ? anchorR * hoverScale : anchorR,
        "stroke-width": sw(ANCHOR_STROKE_PX),
      });
      c.style.fill = "var(--pt-anchor-fill, #ffffff)";
      c.style.stroke = "var(--pt-anchor-stroke, #222)";
      this.anchorsG.appendChild(c);
    }

    clear(this.handlesG);
    for (let i = 0; i < model.points.length; i++) {
      const p = model.points[i];
      if (p.handleIn) {
        this.handlesG.appendChild(handleLine(p, p.handleIn, sw(HANDLE_LINE_PX)));
        const isHovered =
          hovered &&
          hovered.kind === "handle" &&
          hovered.index === i &&
          hovered.side === "in";
        this.handlesG.appendChild(
          handleCircle(p.handleIn, handleR, hoverScale, isHovered, sw(HANDLE_STROKE_PX)),
        );
      }
      if (p.handleOut) {
        this.handlesG.appendChild(handleLine(p, p.handleOut, sw(HANDLE_LINE_PX)));
        const isHovered =
          hovered &&
          hovered.kind === "handle" &&
          hovered.index === i &&
          hovered.side === "out";
        this.handlesG.appendChild(
          handleCircle(p.handleOut, handleR, hoverScale, isHovered, sw(HANDLE_STROKE_PX)),
        );
      }
    }

    if (closeHinted && model.first) {
      this.closeHint.setAttribute("cx", model.first.x);
      this.closeHint.setAttribute("cy", model.first.y);
      this.closeHint.setAttribute("r", 7 / scale);
      this.closeHint.setAttribute("stroke-width", sw(CLOSE_HINT_PX));
      this.closeHint.style.display = "";
    } else {
      this.closeHint.style.display = "none";
    }

    clear(this.modeMarker);
    if (cursor && (mode === "add-point" || mode === "remove-point")) {
      const offset = 12 / scale;
      const r = 7 / scale;
      const cx = cursor.x + offset;
      const cy = cursor.y - offset;
      const ring = elt("circle", {
        cx,
        cy,
        r,
        "stroke-width": sw(MODE_RING_PX),
      });
      ring.style.fill = "var(--pt-mode-bg, #0c0c0c)";
      ring.style.stroke = "var(--pt-mode-fg, #ffffff)";
      this.modeMarker.appendChild(ring);
      const symbol = mode === "add-point" ? "+" : "−";
      const text = elt("text", {
        x: cx,
        y: cy,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        "font-family": "ui-monospace, JetBrains Mono, Menlo, monospace",
        "font-size": 11 / scale,
        "font-weight": "700",
      });
      text.style.fill = "var(--pt-mode-fg, #ffffff)";
      text.textContent = symbol;
      this.modeMarker.appendChild(text);
    }
  }

  setCursor(value) {
    this.svg.style.cursor = value;
  }

  destroy() {
    this.svg.remove();
  }
}

function elt(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}

function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function handleCircle(p, r, hoverScale, hovered, strokeWidth) {
  const c = elt("circle", {
    cx: p.x,
    cy: p.y,
    r: hovered ? r * hoverScale : r,
    "stroke-width": strokeWidth,
  });
  c.style.fill = "var(--pt-handle-fill, #0c0c0c)";
  c.style.stroke = "var(--pt-handle-stroke, #bbb)";
  return c;
}

function handleLine(anchor, h, strokeWidth) {
  const l = elt("line", {
    x1: anchor.x,
    y1: anchor.y,
    x2: h.x,
    y2: h.y,
    "stroke-width": strokeWidth,
  });
  l.style.stroke = "var(--pt-handle-line, #888)";
  return l;
}
