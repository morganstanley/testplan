import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import MarkdownAssertion from "../MarkdownAssertion";

function defaultProps(): ComponentProps<typeof MarkdownAssertion> {
  return {
    assertion: {
      category: "DEFAULT",
      machine_time: "2019-02-12T17:41:43.302500+00:00",
      description: null,
      message:
        "Markdown Test [Github](https://github.com/morganstanley/testplan)\n Test",
      line_no: 123,
      meta_type: "entry",
      type: "Markdown",
      utc_time: "2019-02-12T17:41:43.302494+00:00",
    },
  };
}

describe("MarkdownAssertion", () => {
  let props: ComponentProps<typeof MarkdownAssertion>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders the correct HTML structure", () => {
    rendered = render(<MarkdownAssertion {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
