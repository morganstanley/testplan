import React from "react";
import { render, screen } from "@testing-library/react";

import DictCellRenderer from "../DictCellRenderer";

function valueProps() {
  return {
    value: { value: "BB", type: "aa" },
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
        value: "BB",
        type: "aa",
      },
    },
    colDef: {
      field: "expected",
    },
  };
}

function keyProps() {
  return {
    value: { value: "601", type: "key" },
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
      expected: { value: "B", type: "B" },
    },
    colDef: {
      field: "key",
    },
  };
}

describe("DictCellRenderer", () => {
  it("renders the dict value and its type", () => {
    const { container } = render(<DictCellRenderer {...valueProps()} />);
    expect(screen.getByText("BB")).toBeInTheDocument();
    expect(container.querySelector("sub")).toHaveTextContent("aa");
  });

  it("indents the dict key", () => {
    render(<DictCellRenderer {...keyProps()} />);
    expect(screen.getByText("601").closest("div")?.style.marginLeft).toBe(
      "1.5rem"
    );
  });
});
