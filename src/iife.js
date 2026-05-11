import { PenTool } from "./PenTool.js";

if (typeof globalThis !== "undefined") {
  globalThis.PenTool = PenTool;
}

export { PenTool };
