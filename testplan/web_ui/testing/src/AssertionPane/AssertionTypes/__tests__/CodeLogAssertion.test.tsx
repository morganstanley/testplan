import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import CodeLogAssertion from "../CodeLogAssertion";

function defaultProps(): ComponentProps<typeof CodeLogAssertion> {
  return {
    assertion: {
      category: "DEFAULT",
      machine_time: "2019-02-12T17:41:43.302500+00:00",
      description: null,
      language: "c",
      code: '#include <stdio.h>\nint main()\n{\n    printf("Hello world!")\n    return 0;\n}\n',
      line_no: 123,
      meta_type: "entry",
      type: "CodeLog",
      utc_time: "2019-02-12T17:41:43.302494+00:00",
    },
  };
}

describe("CodeLogAssertion", () => {
  let props: ComponentProps<typeof CodeLogAssertion>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders the correct HTML structure", () => {
    rendered = render(<CodeLogAssertion {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
