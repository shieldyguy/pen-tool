export interface Handle {
  x: number;
  y: number;
}

export interface PathPoint {
  x: number;
  y: number;
  /** Incoming Bézier control handle, or null for a straight segment in. */
  handleIn: Handle | null;
  /** Outgoing Bézier control handle, or null for a straight segment out. */
  handleOut: Handle | null;
}

export interface PathSnapshot {
  /** SVG path `d` string. Closed paths end with `Z`. */
  d: string;
  /** Whether the path is closed (ends with `Z`) or open. */
  closed: boolean;
  /** Anchors with their handles, in viewBox coordinates. */
  points: PathPoint[];
}

export interface PenToolOptions {
  /**
   * Authored coordinate space `[width, height]`. All emitted points are in
   * this space. If omitted, uses the element's pixel dimensions and updates
   * on resize.
   */
  viewBox?: [number, number];
}

export type PathHandler = (path: PathSnapshot) => void;
export type CancelHandler = () => void;

export type LoadInput =
  | PathPoint[]
  | { points: PathPoint[]; closed?: boolean };

export class PenTool {
  /**
   * Mount a pen tool on the given element.
   * The element must have `position: relative` or `absolute`.
   */
  constructor(element: HTMLElement, options?: PenToolOptions);

  /** Subscribe to a path event. Returns the pen tool for chaining. */
  on(event: "path", handler: PathHandler): this;
  on(event: "update", handler: PathHandler): this;
  on(event: "cancel", handler: CancelHandler): this;

  /** Remove a previously-subscribed handler. */
  off(event: "path" | "update", handler: PathHandler): this;
  off(event: "cancel", handler: CancelHandler): this;

  /**
   * Load existing path data for editing. Accepts a points array or a
   * `{ points, closed }` snapshot. Transitions to editing mode.
   */
  load(input: LoadInput): void;

  /** Read the current path state. */
  snapshot(): PathSnapshot;

  /** Clear the current path and reset to drawing mode. */
  clear(): void;

  /** Remove the overlay, detach all listeners. */
  destroy(): void;
}
