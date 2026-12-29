import React from "react";
import { render, screen } from "@testing-library/react";

import FixCellRenderer from "../FixCellRenderer";

function valueProps() {
  return {
    value: { value: "B", type: "B" },
    data: {
      descriptor: {
        lineNo: 667,
        isFix: true,
        indent: 1,
        isListKey: false,
        isFailed: true,
      },
      key: {
        value: 601,
        type: "key",
      },
      value: {
        value: "A",
        type: "str",
      },
      expected: {
        value: "B",
        type: "B",
      },
    },
    colDef: {
      headerName: "Expected",
      field: "expected",
    },
  };
}

describe("FixCellRenderer", () => {
  it("renders the FIX value and its type", () => {
    const { container } = render(<FixCellRenderer {...valueProps()} />);
    expect(screen.getByText("B", { selector: "span" })).toBeInTheDocument();
    expect(container.querySelector("sub")).toHaveTextContent("B");
  });
});
