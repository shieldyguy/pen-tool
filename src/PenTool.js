import { PathModel } from "./PathModel.js";
import { Overlay } from "./Overlay.js";
import * as Hit from "./HitTest.js";

const ANCHOR_HIT_PX = 8;
const HANDLE_HIT_PX = 7;
const SEGMENT_HIT_PX = 8;
const CLOSE_ZONE_PX = 10;
const DRAG_THRESHOLD_PX = 6;
const DOUBLE_ANCHOR_PX = 5;

const MODE_PASSTHROUGH_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "+",
  "=",
  "-",
  "_",
]);

export class PenTool {
  constructor(element, options = {}) {
    if (!element) throw new Error("PenTool: element is required");

    const cs = getComputedStyle(element);
    if (cs.position === "static") {
      console.warn(
        "PenTool: target element should have position: relative or absolute. Overlay positioning will be off otherwise.",
      );
    }

    this.element = element;
    this.options = options;
    this.viewBox = options.viewBox ?? this._pixelViewBox();

    this.model = new PathModel();
    this.overlay = new Overlay(element, this.viewBox);
    this.listeners = new Map();

    this.mode = "drawing";
    this.dragState = null;
    this.cursor = null;
    this.closeHinted = false;
    this.hovered = null;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onResize = this._onResize.bind(this);

    this.overlay.svg.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("keydown", this._onKeyDown);

    this.resizeObserver = new ResizeObserver(this._onResize);
    this.resizeObserver.observe(element);

    this._render();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return this;
  }

  off(event, fn) {
    this.listeners.get(event)?.delete(fn);
    return this;
  }

  clear() {
    this.model.clear();
    this.dragState = null;
    this.closeHinted = false;
    this._setMode("drawing");
  }

  load(input) {
    let points;
    let closed = false;
    if (Array.isArray(input)) {
      points = input;
    } else if (input && Array.isArray(input.points)) {
      points = input.points;
      closed = !!input.closed;
    } else {
      throw new Error(
        "PenTool.load: expected an array of points or { points, closed }",
      );
    }

    this.model.clear();
    for (const p of points) {
      this.model.add({
        x: p.x,
        y: p.y,
        handleIn: p.handleIn ?? null,
        handleOut: p.handleOut ?? null,
      });
    }
    this.model.closed = closed && this.model.length >= 3;
    this.dragState = null;
    this.closeHinted = false;
    this._setMode(this.model.isEmpty ? "drawing" : "editing");
  }

  snapshot() {
    return this.model.snapshot();
  }

  destroy() {
    this.overlay.svg.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("keydown", this._onKeyDown);
    this.resizeObserver.disconnect();
    this.overlay.destroy();
    this.listeners.clear();
  }

  _emit(event, payload) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }

  _emitUpdate() {
    if (this.listeners.get("update")?.size) {
      this._emit("update", this.model.snapshot());
    }
  }

  _pixelViewBox() {
    const r = this.element.getBoundingClientRect();
    return [r.width || 1, r.height || 1];
  }

  _scale() {
    const r = this.element.getBoundingClientRect();
    return (r.width || 1) / this.viewBox[0];
  }

  _toViewBox(clientX, clientY) {
    const r = this.element.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / (r.width || 1)) * this.viewBox[0],
      y: ((clientY - r.top) / (r.height || 1)) * this.viewBox[1],
    };
  }

  _onResize() {
    if (!this.options.viewBox) {
      this.viewBox = this._pixelViewBox();
      this.overlay.setViewBox(this.viewBox);
    }
    this._render();
  }

  _onPointerDown(e) {
    if (e.button !== 0) return;

    e.preventDefault();
    const p = this._toViewBox(e.clientX, e.clientY);
    const scale = this._scale();
    const anchorThreshold = ANCHOR_HIT_PX / scale;
    const handleThreshold = HANDLE_HIT_PX / scale;
    const closeThreshold = CLOSE_ZONE_PX / scale;

    if (this.mode === "add-point") {
      const hit = Hit.findNearestSegment(
        p,
        this.model,
        SEGMENT_HIT_PX / scale,
      );
      if (hit) {
        this.model.splitSegmentAt(hit.segmentIndex, hit.t);
        this._render();
        this._emit("path", this.model.snapshot());
      }
      return;
    }

    if (this.mode === "remove-point") {
      const aIdx = Hit.nearAnchor(p, this.model.points, anchorThreshold);
      if (aIdx >= 0) {
        this.model.removeAt(aIdx);
        this._render();
        this._emit("path", this.model.snapshot());
      }
      return;
    }

    if (this.mode === "editing") {
      const aIdx = Hit.nearAnchor(p, this.model.points, anchorThreshold);
      const hHit = Hit.nearHandle(p, this.model.points, handleThreshold);

      let pickAnchor = aIdx >= 0;
      if (aIdx >= 0 && hHit) {
        const aDist = Hit.dist(p, this.model.points[aIdx]);
        const hPoint =
          hHit.side === "in"
            ? this.model.points[hHit.anchorIndex].handleIn
            : this.model.points[hHit.anchorIndex].handleOut;
        const hDist = Hit.dist(p, hPoint);
        pickAnchor = aDist <= hDist;
      }

      if (pickAnchor) {
        if (e.altKey) {
          this.model.toggleSmoothAt(aIdx);
          this._render();
          this._emit("path", this.model.snapshot());
          return;
        }
        const a = this.model.points[aIdx];
        this.dragState = {
          kind: "edit-anchor",
          pointerId: e.pointerId,
          anchorIndex: aIdx,
          start: p,
          moved: false,
          orig: {
            x: a.x,
            y: a.y,
            handleIn: a.handleIn ? { ...a.handleIn } : null,
            handleOut: a.handleOut ? { ...a.handleOut } : null,
          },
        };
        return;
      }

      if (hHit) {
        const a = this.model.points[hHit.anchorIndex];
        this.dragState = {
          kind: "edit-handle",
          pointerId: e.pointerId,
          anchorIndex: hHit.anchorIndex,
          side: hHit.side,
          wasSmooth: Hit.isSmoothPoint(a),
          start: p,
          moved: false,
        };
        return;
      }

      return;
    }

    // 1. Close-zone (drag-to-close starts here)
    if (
      Hit.inCloseZone(p, this.model.first, closeThreshold, this.model.length)
    ) {
      this.dragState = {
        kind: "closing",
        pointerId: e.pointerId,
        start: p,
        moved: false,
      };
      return;
    }

    // 2. Alt + last anchor's outgoing handle (cusp gesture)
    if (e.altKey && this.model.last?.handleOut) {
      if (Hit.dist(p, this.model.last.handleOut) <= anchorThreshold) {
        this.dragState = {
          kind: "cusp-handle",
          pointerId: e.pointerId,
          anchorIndex: this.model.length - 1,
          frozenHandleIn: this.model.last.handleIn
            ? { ...this.model.last.handleIn }
            : null,
          start: p,
          moved: false,
        };
        return;
      }
    }

    // 3. Existing anchor → no-op (prevent doubled anchors).
    // Uses a tighter threshold than ANCHOR_HIT_PX so users can place
    // close-but-not-on-top anchors. Editing-mode hit-tests still use
    // the generous threshold for easy grabbing.
    if (Hit.nearAnchor(p, this.model.points, DOUBLE_ANCHOR_PX / scale) >= 0) {
      return;
    }

    // 4. Empty space → place new anchor, begin drag for handles
    const idx = this.model.add({ x: p.x, y: p.y });
    this.dragState = {
      kind: "new-anchor",
      pointerId: e.pointerId,
      anchorIndex: idx,
      start: p,
      moved: false,
    };
    this._render();
    this._emitUpdate();
  }

  _onPointerMove(e) {
    const p = this._toViewBox(e.clientX, e.clientY);
    this.cursor = p;
    const scale = this._scale();

    if (this.dragState && this.dragState.pointerId === e.pointerId) {
      if (
        !this.dragState.moved &&
        Hit.dist(p, this.dragState.start) > DRAG_THRESHOLD_PX / scale
      ) {
        this.dragState.moved = true;
      }

      if (this.dragState.moved) {
        const s = this.dragState;
        if (s.kind === "new-anchor") {
          this.model.setSymmetricHandles(s.anchorIndex, p);
        } else if (s.kind === "closing") {
          this.model.setSymmetricHandles(0, p);
        } else if (s.kind === "cusp-handle") {
          const a = this.model.points[s.anchorIndex];
          a.handleOut = { x: p.x, y: p.y };
          a.handleIn = s.frozenHandleIn
            ? { x: s.frozenHandleIn.x, y: s.frozenHandleIn.y }
            : null;
        } else if (s.kind === "edit-anchor") {
          const dx = p.x - s.start.x;
          const dy = p.y - s.start.y;
          const a = this.model.points[s.anchorIndex];
          a.x = s.orig.x + dx;
          a.y = s.orig.y + dy;
          a.handleIn = s.orig.handleIn
            ? { x: s.orig.handleIn.x + dx, y: s.orig.handleIn.y + dy }
            : null;
          a.handleOut = s.orig.handleOut
            ? { x: s.orig.handleOut.x + dx, y: s.orig.handleOut.y + dy }
            : null;
        } else if (s.kind === "edit-handle") {
          const a = this.model.points[s.anchorIndex];
          const nh = { x: p.x, y: p.y };
          const mirror = s.wasSmooth && !e.altKey;
          if (s.side === "in") {
            a.handleIn = nh;
            if (mirror && a.handleOut) {
              a.handleOut = { x: 2 * a.x - nh.x, y: 2 * a.y - nh.y };
            }
          } else {
            a.handleOut = nh;
            if (mirror && a.handleIn) {
              a.handleIn = { x: 2 * a.x - nh.x, y: 2 * a.y - nh.y };
            }
          }
        }
        this._emitUpdate();
      }

      // Keep hover indicator on the item being dragged
      const s = this.dragState;
      if (s.kind === "new-anchor" || s.kind === "edit-anchor") {
        this.hovered = { kind: "anchor", index: s.anchorIndex };
      } else if (s.kind === "edit-handle") {
        this.hovered = { kind: "handle", index: s.anchorIndex, side: s.side };
      } else if (s.kind === "cusp-handle") {
        this.hovered = { kind: "handle", index: s.anchorIndex, side: "out" };
      } else {
        this.hovered = null;
      }
    } else {
      // Not dragging — compute hover state and close-hint
      this.hovered = this._computeHover(p, scale, e.altKey);

      if (this.mode === "drawing" && !this.model.closed) {
        this.closeHinted = Hit.inCloseZone(
          p,
          this.model.first,
          CLOSE_ZONE_PX / scale,
          this.model.length,
        );
      } else {
        this.closeHinted = false;
      }
    }

    this._render();
  }

  _computeHover(p, scale, altKey) {
    const anchorThreshold = ANCHOR_HIT_PX / scale;
    const handleThreshold = HANDLE_HIT_PX / scale;

    if (this.mode === "editing") {
      const aIdx = Hit.nearAnchor(p, this.model.points, anchorThreshold);
      const hHit = Hit.nearHandle(p, this.model.points, handleThreshold);
      if (aIdx >= 0 && hHit) {
        const aDist = Hit.dist(p, this.model.points[aIdx]);
        const a = this.model.points[hHit.anchorIndex];
        const hPoint = hHit.side === "in" ? a.handleIn : a.handleOut;
        const hDist = Hit.dist(p, hPoint);
        return aDist <= hDist
          ? { kind: "anchor", index: aIdx }
          : { kind: "handle", index: hHit.anchorIndex, side: hHit.side };
      }
      if (aIdx >= 0) return { kind: "anchor", index: aIdx };
      if (hHit) return { kind: "handle", index: hHit.anchorIndex, side: hHit.side };
      return null;
    }

    if (this.mode === "remove-point") {
      const aIdx = Hit.nearAnchor(p, this.model.points, anchorThreshold);
      return aIdx >= 0 ? { kind: "anchor", index: aIdx } : null;
    }

    if (this.mode === "drawing" && !this.model.closed) {
      if (altKey && this.model.last?.handleOut) {
        if (Hit.dist(p, this.model.last.handleOut) <= handleThreshold) {
          return { kind: "handle", index: this.model.length - 1, side: "out" };
        }
      }

      // Hover existing anchors during drawing — signals "I see this point."
      // Skip the first anchor when it's in close-zone (the close-hint ring
      // already conveys that state, no need to double-up).
      const aIdx = Hit.nearAnchor(p, this.model.points, anchorThreshold);
      const inCloseZone =
        aIdx === 0 &&
        this.model.length >= 3 &&
        Hit.dist(p, this.model.first) <= CLOSE_ZONE_PX / scale;
      if (aIdx >= 0 && !inCloseZone) {
        return { kind: "anchor", index: aIdx };
      }
    }

    return null;
  }

  _onPointerUp(e) {
    if (!this.dragState || this.dragState.pointerId !== e.pointerId) return;
    const s = this.dragState;
    this.dragState = null;

    if (s.kind === "closing") {
      this.model.close();
      this.closeHinted = false;
      this._setMode("editing");
      this._emit("path", this.model.snapshot());
      return;
    }

    if (this.mode === "editing" && s.moved) {
      this._emit("path", this.model.snapshot());
    }

    this._render();
  }

  _onKeyDown(e) {
    if (e.key === "Escape") {
      if (this.mode === "add-point" || this.mode === "remove-point") {
        this._setMode("editing");
        return;
      }
      if (!this.model.isEmpty && !this.model.closed) {
        this.model.clear();
        this._setMode("drawing");
        this.dragState = null;
        this.closeHinted = false;
        this._emit("cancel");
      }
      return;
    }

    if (e.key === "Backspace" || e.key === "Delete") {
      if (
        this.mode === "drawing" &&
        !this.model.closed &&
        !this.model.isEmpty
      ) {
        e.preventDefault();
        this.model.removeLast();
        this._render();
        this._emitUpdate();
      }
      return;
    }

    if (e.key === "Enter") {
      if (
        this.mode === "drawing" &&
        !this.model.closed &&
        this.model.length >= 2
      ) {
        this._setMode("editing");
        this.closeHinted = false;
        this._emit("path", this.model.snapshot());
      }
      return;
    }

    if (e.key === "+" || e.key === "=") {
      if (this.mode === "editing" || this.mode === "remove-point") {
        this._setMode("add-point");
      }
      return;
    }

    if (e.key === "-" || e.key === "_") {
      if (this.mode === "editing" || this.mode === "add-point") {
        this._setMode("remove-point");
      }
      return;
    }

    if (
      (this.mode === "add-point" || this.mode === "remove-point") &&
      !MODE_PASSTHROUGH_KEYS.has(e.key)
    ) {
      this._setMode("editing");
    }
  }

  _setMode(mode) {
    this.mode = mode;
    const cursor =
      mode === "drawing"
        ? "crosshair"
        : mode === "add-point" || mode === "remove-point"
          ? "crosshair"
          : "default";
    this.overlay.setCursor(cursor);
    this._render();
  }

  _render() {
    const previewTo =
      this.mode === "drawing" &&
      !this.model.closed &&
      !this.dragState &&
      this.cursor &&
      this.model.length > 0
        ? this.cursor
        : null;

    this.overlay.render({
      model: this.model,
      previewTo,
      closeHinted: this.closeHinted,
      scale: this._scale(),
      mode: this.mode,
      cursor: this.cursor,
      hovered: this.hovered,
    });
  }
}
