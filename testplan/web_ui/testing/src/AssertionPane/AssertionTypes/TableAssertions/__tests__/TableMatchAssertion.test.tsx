import React, { type ComponentProps } from "react";
import { render } from "@testing-library/react";

import TableMatchAssertion from "../TableMatchAssertion";

function defaultProps(): ComponentProps<typeof TableMatchAssertion> {
  return {
    assertion: {
      category: "DEFAULT",
      machine_time: "2019-02-12T17:41:43.176922+00:00",
      description: "Table Match: list of list vs list of list",
      exclude_columns: null,
      line_no: 284,
      data: [
        [0, ["Bob", 32, "same"], {}, {}, {}],
        [1, ["Susan", 24, "same"], {}, {}, { ignored: "different" }],
        [2, ["Rick", 67, "same"], { ignored: false }, {}, {}],
      ],
      meta_type: "assertion",
      columns: ["name", "age", "ignored"],
      passed: true,
      include_columns: ["name", "age"],
      type: "TableMatch",
      utc_time: "2019-02-12T17:41:43.176916+00:00",
    },
  };
}

describe("FixMatchAssertion", () => {
  let props: ComponentProps<typeof TableMatchAssertion>;
  let rendered;

  beforeEach(() => {
    props = defaultProps();
    rendered = undefined;
  });

  it("renders every row", async () => {
    rendered = render(<TableMatchAssertion {...props} />);
    for (const text of ["Bob", "Susan", "Rick"]) {
      expect((await rendered.findAllByText(text)).length).toBeGreaterThan(0);
    }
  });
});
