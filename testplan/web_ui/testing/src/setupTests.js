import "react-app-polyfill/stable";
import "jest-canvas-mock";
import "@testing-library/jest-dom";
import { StyleSheetTestUtils } from "aphrodite";

// Fix the issue: https://github.com/plotly/react-plotly.js/issues/115
if (typeof window !== "undefined") {
  window.URL.createObjectURL = function () {};
}

beforeEach(() => StyleSheetTestUtils.suppressStyleInjection());
afterEach(() => StyleSheetTestUtils.clearBufferAndResumeStyleInjection());
