import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { COLUMN_WIDTH } from "../../Common/defaults";

import Toolbar from "../Toolbar";
import {
  ReloadButton,
  ResetButton,
  AbortButton,
  RunAllButton,
} from "../InteractiveButtons";

function defaultProps() {
  return {
    status: "passed",
    handleNavFilter: vi.fn(),
    filterBoxWidth: `${COLUMN_WIDTH}em`,
  };
}

const iconTitles = (container) =>
  Array.from(container.querySelectorAll("title"), (t) => t.textContent);

describe("Toolbar", () => {
  let props;

  beforeEach(() => {
    props = defaultProps();
  });

  it("renders the buttons", () => {
    const { container } = render(<Toolbar {...props} />);
    expect(iconTitles(container)).toMatchSnapshot();
  });

  it.each([
    ["failed", "toolbarFailed"],
    ["unknown", "toolbarUnknown"],
  ])("uses the matching style when status is %s", (status, style) => {
    const { container } = render(<Toolbar {...props} status={status} />);
    expect(container.querySelector(".navbar-collapse").className).toMatch(
      new RegExp(`toolbar.+${style}`)
    );
  });

  it("inserts extra buttons into the toolbar", () => {
    const runAllCbk = vi.fn();
    props.extraButtons = [
      RunAllButton({ running: false, runAllCbk }),
      ReloadButton({ reloading: false, reloadCbk: vi.fn() }),
      ResetButton({ resetting: false, resetStateCbk: vi.fn() }),
      AbortButton({ aborting: false, abortCbk: vi.fn() }),
    ];
    render(<Toolbar {...props} />);
    expect(screen.getByTitle("Reload code")).toBeInTheDocument();
    expect(screen.getByTitle("Abort Testplan")).toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Run all tests"));
    expect(runAllCbk).toHaveBeenCalledTimes(1);
  });
});
