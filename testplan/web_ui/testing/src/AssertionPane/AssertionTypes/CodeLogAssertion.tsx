import React from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import SyntacHighlighterSettings from "./SyntaxHighlighterSettings";
import type { AssertionProps } from "../types";

export default function CodeLogAssertion(
  props: AssertionProps<{ language: string; code: string }>
) {
  return (
    <SyntaxHighlighter
      language={props.assertion.language}
      {...SyntacHighlighterSettings}
    >
      {props.assertion.code}
    </SyntaxHighlighter>
  );
}
