import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import Assertion from "../Assertion";

function defaultProps(): ComponentProps<typeof Assertion> {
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
    assertion,
    uid: "assertion",
    index: 0,
    expand: "false",
    toggleExpand: vi.fn(),
  };
}

describe("Assertion", () => {
  let props: ComponentProps<typeof Assertion>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders the correct HTML structure", () => {
    rendered = render(<Assertion {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
