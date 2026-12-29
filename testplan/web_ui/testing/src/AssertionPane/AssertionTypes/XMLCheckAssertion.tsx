import React from "react";
import { css, StyleSheet } from "aphrodite";
import type { AssertionProps } from "../types";

const XMLCheckAssertion = ({
  assertion,
}: AssertionProps<{ xpath: string; xml: string }>) => {
  const { xpath, xml } = assertion;

  return (
    <>
      <div>
        <strong className={css(styles.title)}>Expected XPath:</strong>
        <span>{xpath}</span>
      </div>
      <pre className={css(styles.inputText)}>{xml.replace(/ {12}/g, "")}</pre>
    </>
  );
};
const styles = StyleSheet.create({
  inputText: {
    paddingTop: "1em",
    marginBottom: "0",
  },
  title: {
    paddingRight: "0.5em",
  },
});

export default XMLCheckAssertion;
