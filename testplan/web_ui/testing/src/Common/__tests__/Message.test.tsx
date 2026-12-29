import React from "react";
import { render, type RenderResult } from "@testing-library/react";

import Message from "../Message";

function defaultProps() {
  return {
    message: "test",
  };
}

describe("Message", () => {
  let props: ReturnType<typeof defaultProps>;
  let mountedMessage: RenderResult | undefined;
  const renderMessage = () => {
    if (!mountedMessage) {
      mountedMessage = render(<Message {...props} />);
    }
    return mountedMessage;
  };

  beforeEach(() => {
    props = defaultProps();
    mountedMessage = undefined;
  });

  it("renders without crashing", () => {
    renderMessage();
  });

  it("renders the correct HTML structure", () => {
    const message = renderMessage();
    expect(message.asFragment()).toMatchSnapshot();
  });
});
