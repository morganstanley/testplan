import React from "react";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";

import PlotlyAssertion from "../PlotlyAssertion";
import { RED } from "../../../Common/defaults";

function defaultProps() {
  return {
    assertion: {
      type: "Plotly",
      meta_type: "entry",
      utc_time: "2021-06-03T08:31:16.613418+00:00",
      category: "DEFAULT",
      flag: "DEFAULT",
      hash: "f97c8d4c90fccc79e6921ba62583c7ad99b71561",
      filesize: 7813,
      source_path: "1f8037cf-ec3e-48e2-8329-d2910ad04ca6.json",
      style: null,
      machine_time: "2021-06-03T16:31:16.613430+00:00",
      orig_filename: "1f8037cf-ec3e-48e2-8329-d2910ad04ca6.json",
      dst_path:
        "1f8037cf-ec3e-48e2-8329-d2910ad04ca6-f97c8d4c90fccc79e6921ba62583c7ad99b71561-7813.json",
      line_no: 71,
      description: "Task",
    },
  };
}

describe("PlotlyAssertion", () => {
  it("shows a spinner while the plot data loads", () => {
    const mock = new MockAdapter(axios);
    mock.onAny().reply(() => new Promise(() => {}));
    const props = defaultProps();
    render(<PlotlyAssertion {...props} reportUid="123" />);

    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(mock.history.get.map(({ url }) => url)).toEqual([
      `/api/v1/reports/123/attachments/${props.assertion.dst_path}`,
    ]);
    mock.restore();
  });

  it("shows the error in red when loading fails", async () => {
    const mock = new MockAdapter(axios);
    mock.onAny().reply(404);
    render(<PlotlyAssertion {...defaultProps()} reportUid="123" />);

    expect(
      await screen.findByText("Request failed with status code 404")
    ).toHaveStyle({ color: RED });
    mock.restore();
  });
});
