import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";

import ResourcePanel from "../ResourcePanel";
import { RED } from "../../Common/defaults";

it("shows the error in red when loading fails", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const mock = new MockAdapter(axios);
  mock.onAny().reply(404);
  const report = { resource_meta_path: "meta.json", timer: {}, entries: [] };
  render(<ResourcePanel report={report} />, { wrapper: MemoryRouter });

  expect(
    await screen.findByText("Request failed with status code 404")
  ).toHaveStyle({ color: RED });
  mock.restore();
});
