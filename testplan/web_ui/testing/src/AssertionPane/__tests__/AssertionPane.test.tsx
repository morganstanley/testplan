import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import AssertionPane from "../AssertionPane";

function defaultProps(): ComponentProps<typeof AssertionPane> {
  const assertion = {
    category: "DEFAULT",
    machine_time: "2019-02-12T17:41:42.795536+00:00",
    description: null,
    line_no: 25,
    label: "==",
    second: "foo",
    meta_type: "assertion",
    passed: true,
    type: "Equal",
    utc_time: "2019-02-12T17:41:42.795530+00:00",
    first: "foo",
  };
  return {
    assertions: [assertion],
    logs: [],
    descriptionEntries: [],
    testcaseUid: "22758cc5-8a89-472b-bf67-b64dbc2c0b40",
  };
}

describe("AssertionPane", () => {
  let props: ComponentProps<typeof AssertionPane>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders the correct HTML structure", () => {
    rendered = render(<AssertionPane {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
