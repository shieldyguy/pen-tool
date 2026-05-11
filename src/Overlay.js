const NS = "http://www.w3.org/2000/svg";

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

    this.pathEl = elt("path", {
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": "1.5",
      "vector-effect": "non-scaling-stroke",
    });
    this.pathEl.style.pointerEvents = "none";
    svg.appendChild(this.pathEl);

    this.handlesG = elt("g");
    this.handlesG.style.pointerEvents = "none";
    svg.appendChild(this.handlesG);

    this.anchorsG = elt("g");
    this.anchorsG.style.pointerEvents = "none";
    svg.appendChild(this.anchorsG);

    this.closeHint = elt("circle", {
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": "1",
      "vector-effect": "non-scaling-stroke",
      r: "0",
    });
    this.closeHint.style.pointerEvents = "none";
    this.closeHint.style.display = "none";
    svg.appendChild(this.closeHint);

    parent.appendChild(svg);
  }

  setViewBox(viewBox) {
    this.viewBox = viewBox;
    this.svg.setAttribute("viewBox", `0 0 ${viewBox[0]} ${viewBox[1]}`);
  }

  render({ model, previewTo, closeHinted, scale }) {
    const anchorR = 4 / scale;
    const handleR = 3 / scale;

    if (model.isEmpty) {
      this.pathEl.removeAttribute("d");
    } else {
      this.pathEl.setAttribute("d", model.toDString({ previewTo }));
    }

    clear(this.anchorsG);
    for (const p of model.points) {
      this.anchorsG.appendChild(
        elt("circle", {
          cx: p.x,
          cy: p.y,
          r: anchorR,
          fill: "#ffffff",
          stroke: "#222",
          "stroke-width": "1",
          "vector-effect": "non-scaling-stroke",
        }),
      );
    }

    clear(this.handlesG);
    for (const p of model.points) {
      if (p.handleIn) {
        this.handlesG.appendChild(handleLine(p, p.handleIn));
        this.handlesG.appendChild(handleCircle(p.handleIn, handleR));
      }
      if (p.handleOut) {
        this.handlesG.appendChild(handleLine(p, p.handleOut));
        this.handlesG.appendChild(handleCircle(p.handleOut, handleR));
      }
    }

    if (closeHinted && model.first) {
      this.closeHint.setAttribute("cx", model.first.x);
      this.closeHint.setAttribute("cy", model.first.y);
      this.closeHint.setAttribute("r", 7 / scale);
      this.closeHint.style.display = "";
    } else {
      this.closeHint.style.display = "none";
    }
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

function handleCircle(p, r) {
  return elt("circle", {
    cx: p.x,
    cy: p.y,
    r,
    fill: "#0c0c0c",
    stroke: "#bbb",
    "stroke-width": "1",
    "vector-effect": "non-scaling-stroke",
  });
}

function handleLine(anchor, h) {
  return elt("line", {
    x1: anchor.x,
    y1: anchor.y,
    x2: h.x,
    y2: h.y,
    stroke: "#888",
    "stroke-width": "1",
    "vector-effect": "non-scaling-stroke",
  });
}
