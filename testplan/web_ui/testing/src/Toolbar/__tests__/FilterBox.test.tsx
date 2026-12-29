import React, { type ComponentProps } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { TestplanReport } from "../../Common/types";
import FilterBox from "../FilterBox";

const EXTENDED_SEARCH = "Extended Search - Search by parameters";
const PLACEHOLDER = "Search for tests, or tags...";

const emptyReport = (uid: string): TestplanReport => ({
  uid,
  name: uid,
  status: "passed",
  timer: {},
  entries: [],
});

describe("FilterBox", () => {
  let props: ComponentProps<typeof FilterBox>;

  beforeEach(() => {
    props = { handleNavFilter: vi.fn() };
  });

  it("focuses the search input", () => {
    render(<FilterBox {...props} />);
    expect(screen.getByPlaceholderText(PLACEHOLDER)).toHaveFocus();
    expect(screen.queryByTitle(EXTENDED_SEARCH)).not.toBeInTheDocument();
  });

  it("calls handleNavFilter when text is typed", async () => {
    render(<FilterBox {...props} />);
    fireEvent.change(screen.getByPlaceholderText(PLACEHOLDER), {
      target: { value: "Test" },
    });
    await waitFor(() => expect(props.handleNavFilter).toHaveBeenCalledTimes(1));
    expect(props.handleNavFilter).toHaveBeenCalledWith({
      text: "Test",
      filters: [{ type: "free-text", search: "Test" }],
    });
  });

  it("closes and resets extended search when the report changes", () => {
    props.onExtendedSearchNavigate = vi.fn();
    const { rerender } = render(
      <FilterBox {...props} report={emptyReport("old-report")} />
    );
    fireEvent.click(screen.getByTitle(EXTENDED_SEARCH));
    fireEvent.change(screen.getByRole("combobox", { expanded: false }), {
      target: { value: "case" },
    });
    expect(screen.getByDisplayValue("case")).toBeInTheDocument();

    rerender(<FilterBox {...props} report={emptyReport("new-report")} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTitle(EXTENDED_SEARCH));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("case")).not.toBeInTheDocument();
  });

  it("shows extended search when navigation is available", () => {
    props.onExtendedSearchNavigate = vi.fn();
    render(<FilterBox {...props} report={emptyReport("report")} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle(EXTENDED_SEARCH));
    expect(
      screen.getByRole("dialog", { name: "Extended Search" })
    ).toBeInTheDocument();
  });
});
