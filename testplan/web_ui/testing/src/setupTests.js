import "vitest-canvas-mock";
import "@testing-library/jest-dom";
import { StyleSheetTestUtils } from "aphrodite";

// Fix the issue: https://github.com/plotly/react-plotly.js/issues/115
window.URL.createObjectURL = function () {};

window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

beforeEach(() => StyleSheetTestUtils.suppressStyleInjection());
afterEach(() => StyleSheetTestUtils.clearBufferAndResumeStyleInjection());
