import React, { Component } from "react";
import { StyleSheet, css } from "aphrodite";

import { MEDIUM_GREY } from "./defaults";

/**
 * Displayed a message in the center of the container.
 */
class Message extends Component<{
  message?: string | null;
  tag?: keyof JSX.IntrinsicElements;
}> {
  render() {
    const Tag = this.props.tag || "h1";
    return <Tag className={css(styles.message)}>{this.props.message}</Tag>;
  }
}

const styles = StyleSheet.create({
  message: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    alignItems: "center",
    textAlign: "center",
    flex: 1,
    color: MEDIUM_GREY,
  },
});

export default Message;
