/* Unit tests for the InteractiveNav component. */
import React from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Nav from "../Nav";
import { FakeInteractiveReport } from "../../Common/sampleReports";
import { useTreeViewPreference } from "../../UserSettings/UserSettings";
import { PropagateIndices } from "../../Report/reportUtils";
import { getDefaultStore } from "jotai";

const report = PropagateIndices(FakeInteractiveReport);

describe.each([
  { title: "List", useTreeView: false },
  { title: "TreeView", useTreeView: true },
])("Nav with $title", ({ useTreeView }) => {
  it("renders and matches snapshot", () => {
    getDefaultStore().set(useTreeViewPreference, useTreeView);
    const renderedNav = render(
      <Nav
        interactive={true}
        report={report}
        selected={[report]}
        url="/interactive/:uid/:selection*"
        filter={null}
        displayEmpty={true}
        displayTags={false}
        displayTime={false}
        handleNavClick={jest.fn()}
        handleClick={jest.fn()}
        envCtrlCallback={jest.fn()}
      />, { wrapper: MemoryRouter }
    );
    expect(renderedNav.asFragment()).toMatchSnapshot();
  });
});
