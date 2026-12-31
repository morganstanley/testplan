/**
 * Unit tests for the InteractiveButtons module
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import {
  ReloadButton,
  ResetButton,
  AbortButton,
  RunAllButton,
} from "../InteractiveButtons";

describe.each([
  {
    name: "ReloadButton",
    button: (busy: boolean, onClick: () => void) => (
      <ReloadButton reloading={busy} reloadCbk={onClick} />
    ),
    title: "Reload code",
    busyTitle: "Reloading...",
  },
  {
    name: "ResetButton",
    button: (busy: boolean, onClick: () => void) => (
      <ResetButton resetting={busy} resetStateCbk={onClick} />
    ),
    title: "Reset all MultiTest environments and reports",
    busyTitle: "Resetting...",
  },
  {
    name: "AbortButton",
    button: (busy: boolean, onClick: () => void) => (
      <AbortButton aborting={busy} abortCbk={onClick} />
    ),
    title: "Abort Testplan",
    busyTitle: "Aborting...",
  },
  {
    name: "RunAllButton",
    button: (busy: boolean, onClick: () => void) => (
      <RunAllButton running={busy} runAllCbk={onClick} />
    ),
    title: "Run all tests",
    busyTitle: "Running tests...",
  },
])("$name", ({ button, title, busyTitle }) => {
  it("calls back when clicked", () => {
    const onClick = vi.fn();
    render(button(false, onClick));
    fireEvent.click(screen.getByTitle(title));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("ignores clicks while in progress", () => {
    const onClick = vi.fn();
    render(button(true, onClick));
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle(busyTitle));
    expect(onClick).not.toHaveBeenCalled();
  });
});
