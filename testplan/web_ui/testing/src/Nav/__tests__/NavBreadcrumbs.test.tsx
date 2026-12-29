import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { ReportItem } from "../../Common/types";
import NavBreadcrumbs from "../NavBreadcrumbs";

function defaultProps(): ComponentProps<typeof NavBreadcrumbs> {
  const entry: ReportItem = {
    uid: "123",
    name: "test",
    description: "desc",
    status: "passed",
    category: "testplan",
    counter: {
      passed: 0,
      failed: 0,
      total: 0,
    },
    timer: {},
    entries: [],
    uids: ["123"],
  };
  return {
    entries: [entry],
    url: "/testplan/:uid/:selection*",
  };
}

describe("NavBreadcrumbs", () => {
  const props = defaultProps();

  it("renders the correct HTML structure", () => {
    const navBreadcrumbs = render(<NavBreadcrumbs {...props} />, {
      wrapper: MemoryRouter,
    });
    expect(navBreadcrumbs.asFragment()).toMatchSnapshot();
  });
});
