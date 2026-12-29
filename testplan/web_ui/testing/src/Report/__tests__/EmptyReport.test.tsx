/* Tests the EmptyReport component. */
import React from "react";
import { render } from "@testing-library/react";

import EmptyReport from "../EmptyReport";

describe("EmptyReport", () => {
  it("shows a 404 message by default", () => {
    const { getByText } = render(<EmptyReport />);
    expect(getByText("404: Page Not Found")).toBeInTheDocument();
  });

  it("shows a custom error message", () => {
    const { getByText } = render(<EmptyReport message="418 I'm a teapot" />);
    expect(getByText("418 I'm a teapot")).toBeInTheDocument();
  });
});
