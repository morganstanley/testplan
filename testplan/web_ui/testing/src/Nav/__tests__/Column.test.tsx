import React from "react";
import { render } from "@testing-library/react";

import Column from "../Column";

describe("Column", () => {
  it("renders the correct HTML structure", () => {
    const column = render(
      <Column width="20em" handleColumnResizing={vi.fn()}>
        <p className="unique" />
      </Column>
    );
    expect(column.asFragment()).toMatchSnapshot();
  });
});
