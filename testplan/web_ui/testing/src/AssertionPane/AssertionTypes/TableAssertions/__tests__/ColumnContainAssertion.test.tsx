import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import ColumnContainAssertion from "../ColumnContainAssertion";

function defaultProps(): ComponentProps<typeof ColumnContainAssertion> {
  return {
    assertion: {
      category: "DEFAULT",
      machine_time: "2019-02-12T17:41:43.215324+00:00",
      description: null,
      column: "symbol",
      type: "ColumnContain",
      line_no: 454,
      meta_type: "assertion",
      passed: false,
      values: ["AAPL", "AMZN"],
      data: [
        [0, "AAPL", true],
        [1, "GOOG", false],
        [2, "FB", false],
        [3, "AMZN", true],
        [4, "MSFT", false],
      ],
      utc_time: "2019-02-12T17:41:43.215318+00:00",
    },
  };
}

describe("DictLogAssertion", () => {
  let props: ComponentProps<typeof ColumnContainAssertion>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders every row", async () => {
    rendered = render(<ColumnContainAssertion {...props} />);
    for (const text of ["AAPL", "GOOG", "FB", "AMZN", "MSFT"]) {
      expect((await rendered.findAllByText(text)).length).toBeGreaterThan(0);
    }
  });
});
