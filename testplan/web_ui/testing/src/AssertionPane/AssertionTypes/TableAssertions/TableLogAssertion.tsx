import React from "react";
import TableBaseAssertion from "./TableBaseAssertion";

import {
  prepareTableLogColumnDefs,
  prepareTableLogRowData,
  type TableCellValue,
} from "./tableAssertionUtils";
import type { AssertionProps } from "../../types";

/**
 * Component that are used to render TableLog assertion.
 */
export default function TableLogAssertion(
  props: AssertionProps<{
    columns: string[];
    table: TableCellValue[][];
    indices?: number[];
    display_index?: boolean;
  }>
) {
  let columnDefs = prepareTableLogColumnDefs(
    props.assertion.columns,
    props.assertion.display_index
  );
  let rowData = prepareTableLogRowData(
    props.assertion.indices || [...Array(props.assertion.table.length).keys()],
    props.assertion.table,
    props.assertion.columns,
    props.assertion.display_index
  );

  return <TableBaseAssertion columns={columnDefs} rows={rowData} />;
}
