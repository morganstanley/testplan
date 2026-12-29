import React from "react";
import ReactMarkdown, { type ReactMarkdownOptions } from "react-markdown";
import type { CodeComponent as CodeRenderer } from "react-markdown/src/ast-to-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import rehypeRaw from "rehype-raw";
import SyntacHighlighterSettings from "./SyntaxHighlighterSettings";
import type { AssertionProps } from "../types";

function CodeComponent({
  node,
  inline,
  className,
  children,
  ref,
  ...props
}: Parameters<CodeRenderer>[0]) {
  const match = /language-(\w+)/.exec(className || "");
  return !inline && match ? (
    <SyntaxHighlighter
      language={match[1]}
      {...props}
      {...SyntacHighlighterSettings}
    >
      {String(children).replace(/\n$/, "")}
    </SyntaxHighlighter>
  ) : (
    <code className={className} {...props}>
      {children}
    </code>
  );
}

export default function MarkdownAssertion(
  props: AssertionProps<{ message: string; escape?: boolean }>
) {
  const rehypePlugins = (
    props.assertion.escape ? [] : [rehypeRaw]
  ) as ReactMarkdownOptions["rehypePlugins"];
  return (
    <ReactMarkdown
      children={props.assertion.message}
      rehypePlugins={rehypePlugins}
      components={{
        code: (props) => <CodeComponent {...props} />,
      }}
    />
  );
}
