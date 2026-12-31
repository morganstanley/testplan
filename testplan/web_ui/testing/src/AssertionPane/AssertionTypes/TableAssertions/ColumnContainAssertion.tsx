import React from "react";
import TableBaseAssertion from "./TableBaseAssertion";

import {
  prepareTableColumnContainColumnDefs,
  prepareTableColumnContainRowData,
  prepareTableColumnContainPreText,
  type ColumnContainLine,
} from "./tableAssertionUtils";
import type { AssertionProps } from "../../types";

/**
 * Component that are used to render ColumnContain assertion.
 */
export default function ColumnContainAssertion(
  props: AssertionProps<{
    column: string;
    data: ColumnContainLine[];
    values: (string | number)[];
  }>
) {
  let columns = prepareTableColumnContainColumnDefs(props.assertion.column);
  let rows = prepareTableColumnContainRowData(
    props.assertion.data,
    props.assertion.values
  );

  let preText = (
    <>Values: [{prepareTableColumnContainPreText(props.assertion.values)}]</>
  );

  return <TableBaseAssertion columns={columns} rows={rows} preText={preText} />;
}
