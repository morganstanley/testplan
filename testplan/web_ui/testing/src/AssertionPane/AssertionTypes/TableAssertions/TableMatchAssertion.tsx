import React from "react";
import TableBaseAssertion from "./TableBaseAssertion";

import {
  prepareTableMatchColumnDefs,
  prepareTableRowData,
  type TableMatchLine,
} from "./tableAssertionUtils";
import type { AssertionProps } from "../../types";

/**
 * Component that are used to render TableMatch assertion.
 */
export default function TableMatchAssertion(
  props: AssertionProps<{
    columns: string[];
    data: TableMatchLine[];
    include_columns?: string[] | null;
    exclude_columns?: string[] | null;
  }>
) {
  let columns = prepareTableMatchColumnDefs(
    props.assertion.columns,
    props.assertion.include_columns,
    props.assertion.exclude_columns
  );
  let rows = prepareTableRowData(props.assertion.data, props.assertion.columns);

  return <TableBaseAssertion columns={columns} rows={rows} />;
}
