/* Test the AttachmentAssertions components. */
import React from "react";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";

import { AttachmentAssertion } from "../AttachmentAssertions";

const defaultAssertionProps = {
  category: "DEFAULT",
  machine_time: "2019-02-12T17:41:43.312797+00:00",
  description: null,
  line_no: 675,
  meta_type: "entry",
  utc_time: "2019-02-12T17:41:43.312789+00:00",
};

const defaultReportUid = "123";

const HASH = "cd4f4c6e94971896a71b4a1d47785a90b19f6565";
const attachment = (extension: string) => ({
  ...defaultAssertionProps,
  type: "Attachment",
  description: "my attachment",
  dst_path: `tmpfile-${HASH}-900.${extension}`,
  filesize: 900,
  hash: HASH,
  orig_filename: `tmpfile.${extension}`,
  source_path: `/tmp/tmpfile.${extension}`,
});

describe("AttachmentAssertion", () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(axios);
  });

  afterEach(() => {
    mock.restore();
  });

  it.each([
    ["the batch API", defaultReportUid, "/api/v1/reports/123/attachments"],
    ["the interactive API", null, "/api/v1/interactive/attachments"],
  ])("previews a text file from %s", async (_, reportUid, prefix) => {
    const src = `${prefix}/tmpfile-${HASH}-900.txt`;
    mock.onGet(src).reply(200, "file content");
    render(
      <AttachmentAssertion
        assertion={attachment("txt")}
        reportUid={reportUid}
      />
    );
    expect(await screen.findByText("file content")).toBeInTheDocument();
    expect(screen.getByText("Download").closest("a")).toHaveAttribute(
      "href",
      src
    );
  });

  it("previews an image", () => {
    const src = `/api/v1/reports/123/attachments/tmpfile-${HASH}-900.png`;
    render(
      <AttachmentAssertion
        assertion={attachment("png")}
        reportUid={defaultReportUid}
      />
    );
    expect(screen.getByAltText("my attachment")).toHaveAttribute("src", src);
    expect(screen.getByText("Download").closest("a")).toHaveAttribute(
      "href",
      src
    );
  });

  it("offers only a download for an unknown filetype", () => {
    render(
      <AttachmentAssertion
        assertion={attachment("xyz")}
        reportUid={defaultReportUid}
      />
    );
    const link = screen.getByText("Download").closest("a");
    expect(link).toHaveAttribute(
      "href",
      `/api/v1/reports/123/attachments/tmpfile-${HASH}-900.xyz`
    );
    expect(link).toHaveAttribute("download", "tmpfile.xyz");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(mock.history.get).toHaveLength(0);
  });
});
