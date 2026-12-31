import React from "react";
import { render } from "@testing-library/react";

import NotImplementedAssertion from "../NotImplementedAssertion";

describe("NotImplementedAssertion", () => {
  it("renders the correct HTML structure", () => {
    const rendered = render(<NotImplementedAssertion />);
    expect(rendered.asFragment()).toMatchSnapshot();
  });
});
