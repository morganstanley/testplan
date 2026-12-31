/* Test the AttachmentAssertions components. */
import React from "react";
import { render, screen } from "@testing-library/react";

import { AttachedDirAssertion } from "../AttachedDirAssertion";

const defaultAssertionProps = {
  category: "DEFAULT",
  machine_time: "2019-03-26T17:20:45.793127+00:00",
  description: null,
  line_no: 676,
  meta_type: "entry",
  utc_time: "2019-03-26T17:20:45.793132+00:00",
};

const defaultReportUid = "123";

describe("AttachedDirAssertion", () => {
  it("renders an attached directory", () => {
    const assertionProps = {
      ...defaultAssertionProps,
      type: "Directory",
      dst_path: "4ac48da114046bd1246631bc1feb04c4",
      source_path:
        "/tmp/testplan/basic-test/mtest/scratch/4ac48da114046bd1246631bc1feb04c4",
      ignore: null,
      only: ["*.py", "*.html"],
      recursive: true,
      file_list: ["index.html", "__init__.py", "subdir/module.py"],
    };
    render(
      <AttachedDirAssertion
        assertion={assertionProps}
        reportUid={defaultReportUid}
      />
    );

    expect(screen.getByText(assertionProps.source_path)).toBeInTheDocument();
    expect(screen.getByText("3 files")).toBeInTheDocument();

    const url =
      "/api/v1/reports/123/attachments/4ac48da114046bd1246631bc1feb04c4";
    const html = screen.getByText("index.html");
    expect(html).toHaveAttribute("href", `${url}/index.html`);
    expect(html).toHaveAttribute("target", "_blank");
    const module = screen.getByText("subdir/module.py");
    expect(module).toHaveAttribute("href", `${url}/subdir/module.py`);
    expect(module).toHaveAttribute("download", "module.py");
  });
});
