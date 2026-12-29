import React from "react";
import { render } from "@testing-library/react";
import XMLCheckAssertion from "../XMLCheckAssertion";

describe("XMLChekAssertion", () => {
  it("renders", () => {
    const props = {
      assertion: {
        category: "DEFAULT",
        machine_time: "2019-02-12T17:41:43.321541+00:00",
        description: "Simple XML check for existence of xpath.",
        xpath: "/Root/Test",
        xml: "<Root>\n                <Test>Foo</Test>\n            </Root>\n",
        data: [],
        line_no: 710,
        tags: null,
        meta_type: "assertion",
        passed: true,
        message: "xpath: `/Root/Test` exists in the XML.",
        type: "XMLCheck",
        namespaces: null,
        utc_time: "2019-02-12T17:41:43.321534+00:00",
      },
    };
    const rendered = render(<XMLCheckAssertion {...props} />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
