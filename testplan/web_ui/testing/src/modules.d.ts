declare module "react-copy-html-to-clipboard" {
  import type { Component, ReactElement } from "react";

  export default class CopyToClipboard extends Component<{
    text: string;
    children: ReactElement;
    options?: { asHtml?: boolean };
  }> {}
}
