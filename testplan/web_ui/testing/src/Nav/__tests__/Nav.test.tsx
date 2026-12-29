import React from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Nav from "../Nav";
import { TESTPLAN_REPORT } from "../../Common/sampleReports";
import { PropagateIndices } from "../../Report/reportUtils";
import { getDefaultStore } from "jotai";
import { useTreeViewPreference } from "../../UserSettings/UserSettings";

const report = PropagateIndices(TESTPLAN_REPORT);
const defaultProps = {
  report,
  selected: [report],
  navListWidth: "20em",
  handleColumnResizing: vi.fn(),
  filter: null,
  displayTags: false,
  displayTime: false,
  url: "/testplan/:uid/:selection*",
};

describe.each([
  { title: "List", useTreeView: false },
  { title: "TreeView", useTreeView: true },
])("Nav with $title", ({ useTreeView }) => {
  it("renders and matches snapshot", () => {
    getDefaultStore().set(useTreeViewPreference, useTreeView);
    const rendered = render(<Nav {...defaultProps} />, {
      wrapper: MemoryRouter,
    });
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
