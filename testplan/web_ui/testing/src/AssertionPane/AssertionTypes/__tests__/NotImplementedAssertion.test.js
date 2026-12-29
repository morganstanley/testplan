import React from "react";
import { render } from "@testing-library/react";

import NotImplementedAssertion from "../NotImplementedAssertion";

function defaultProps() {
  return {
    assertion: {
      category: "DEFAULT",
      machine_time: "2019-02-12T17:41:43.302500+00:00",
      description: null,
      line_no: 579,
      meta_type: "entry",
      type: "Unknown",
      utc_time: "2019-02-12T17:41:43.302494+00:00",
    },
  };
}

describe("NotImplementedAssertion", () => {
  let props;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders the correct HTML structure", () => {
    rendered = render(<NotImplementedAssertion {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
