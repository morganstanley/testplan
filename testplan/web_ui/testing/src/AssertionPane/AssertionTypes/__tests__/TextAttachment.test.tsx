/* Unit tests for the TextAttachment component. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";

import TextAttachment from "../TextAttachment";

const SRC = "/var/tmp/attachment.txt";
const LINE = "Test line\n";

describe("TextAttachment", () => {
  let mock: MockAdapter;
  const renderAttachment = () =>
    render(
      <TextAttachment src={SRC} file_name="attachment.txt" file_size={530} />
    );

  beforeEach(() => {
    mock = new MockAdapter(axios);
  });

  afterEach(() => {
    mock.restore();
  });

  it("shows the last lines, then all lines when expanded", async () => {
    mock.onGet(SRC).reply(200, LINE.repeat(53));
    const { container } = renderAttachment();
    const text = () => container.querySelector("pre")?.textContent;

    await waitFor(() =>
      expect(text()).toContain("...\n" + LINE.repeat(19) + "<newline>")
    );
    expect(screen.getByText("Download").closest("a")).toHaveAttribute(
      "href",
      SRC
    );

    fireEvent.click(screen.getByText("Expand"));
    expect(text()).toContain(LINE.repeat(53) + "<newline>");
  });

  it.each([
    ["JSON", "application/json", { message: "Service Unavailable" }],
    ["text", "application/txt", "Service Unavailable"],
  ])("shows a %s error from the backend", async (_, type, body) => {
    mock.onGet(SRC).reply(503, body, { "content-type": type });
    renderAttachment();
    expect(await screen.findByText("Service Unavailable")).toBeInTheDocument();
  });
});
