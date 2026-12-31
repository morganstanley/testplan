import type { Assertion } from "../Common/types";

/** Props of every assertion component. */
export interface AssertionProps<Fields = unknown> {
  assertion: Assertion & Fields;
  index?: number;
  filter?: string[] | null;
  reportUid?: string | null;
  displayPath?: boolean;
}
