import React from "react";
import { render } from "@testing-library/react";

import Message from "../Message";

function defaultProps() {
  return {
    left: "1.5em",
    message: "test",
  };
}

describe("Message", () => {
  let props;
  let mountedMessage;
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
