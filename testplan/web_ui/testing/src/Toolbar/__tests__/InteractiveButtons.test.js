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
    Button: ReloadButton,
    callback: "reloadCbk",
    flag: "reloading",
    title: "Reload code",
    busyTitle: "Reloading...",
  },
  {
    name: "ResetButton",
    Button: ResetButton,
    callback: "resetStateCbk",
    flag: "resetting",
    title: "Reset all MultiTest environments and reports",
    busyTitle: "Resetting...",
  },
  {
    name: "AbortButton",
    Button: AbortButton,
    callback: "abortCbk",
    flag: "aborting",
    title: "Abort Testplan",
    busyTitle: "Aborting...",
  },
  {
    name: "RunAllButton",
    Button: RunAllButton,
    callback: "runAllCbk",
    flag: "running",
    title: "Run all tests",
    busyTitle: "Running tests...",
  },
])("$name", ({ Button, callback, flag, title, busyTitle }) => {
  it("calls back when clicked", () => {
    const onClick = jest.fn();
    render(<Button {...{ [callback]: onClick, [flag]: false }} />);
    fireEvent.click(screen.getByTitle(title));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("ignores clicks while in progress", () => {
    const onClick = jest.fn();
    render(<Button {...{ [callback]: onClick, [flag]: true }} />);
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle(busyTitle));
    expect(onClick).not.toHaveBeenCalled();
  });
});
