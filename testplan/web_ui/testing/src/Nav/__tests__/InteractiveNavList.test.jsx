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
        breadcrumbLength={1}
        width={"28em"}
        handleNavClick={() => undefined}
        filter={null}
        displayEmpty={true}
        displayTags={false}
        displayTime={false}
        handleClick={(e, action) => undefined}
        envCtrlCallback={(e, action) => undefined}
      />, { wrapper: MemoryRouter }
    );
    expect(renderedNavList.asFragment()).toMatchSnapshot();
  });
});
