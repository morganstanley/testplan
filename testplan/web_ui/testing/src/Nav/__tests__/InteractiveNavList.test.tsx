/* Unit tests for the InteractiveNavList component. */
import React from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import NavList from "../NavList";
import { FakeInteractiveReport } from "../../Common/sampleReports";
import { PropagateIndices } from "../../Report/reportUtils";

describe("InteractiveNavList", () => {
  it("renders and matches snapshot", () => {
    const entries = PropagateIndices(FakeInteractiveReport).entries;
    const renderedNavList = render(
      <NavList
        interactive={true}
        entries={entries}
        width={"28em"}
        handleColumnResizing={() => undefined}
        url="/interactive/:uid/:selection*"
        filter={null}
        displayEmpty={true}
        displaySkipped={true}
        displayTags={false}
        displayTime={false}
        handleClick={() => undefined}
        envCtrlCallback={() => undefined}
      />,
      { wrapper: MemoryRouter }
    );
    expect(renderedNavList.asFragment()).toMatchSnapshot();
  });
});
