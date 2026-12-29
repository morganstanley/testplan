/** @module tableAssertionUtils */

import React from "react";
import type {
  CellClassParams,
  CellStyle,
  ColDef,
  ICellRendererParams,
  ProcessCellForExportParams,
} from "ag-grid-community";
import { useParams, Link } from "react-router-dom";
import _ from "lodash";
import { css, StyleSheet } from "aphrodite";
import { generateURLWithParameters } from "./../../../Common/utils";

type Scalar = string | number | boolean | null | undefined;

export interface LinkValue {
  type: "link";
  link: string | null;
  title?: string | null;
  inner?: boolean;
  new_window?: boolean;
}

interface FormattedValue {
  type: "formattedValue";
  value: Scalar;
  display: string;
}

export type TableCellValue = Scalar | LinkValue | FormattedValue;

type TableRow = Record<string, unknown>;

interface MatchRow extends TableRow {
  id: number;
  ev: "Expected" | "Value";
  passed: Record<string, boolean>;
}

interface ColumnContainRow {
  id: number;
  value: Scalar;
  expected: Scalar[];
  passed: boolean;
}

export type TableMatchLine = [
  index: number,
  data: Scalar[],
  diff: Record<string, unknown>,
  errors: Record<string, unknown>,
  extra: Record<string, unknown>
];

export type ColumnContainLine = [
  index: number,
  value: Scalar,
  passed: boolean
];

interface TableCell {
  cell: TableCellValue;
  render(): React.ReactElement;
  compare(other: TableCell): number;
  getValue(): Scalar;
}

// Saved reports may predate link validation in the Python serializer.
function isSafeTableLink(
  link: string | null,
  inner?: boolean
): link is string {
  if (
    typeof link !== "string" ||
    !link ||
    link !== link.trim() ||
    link.startsWith("//") ||
    /[\\\p{Cc}]/u.test(link)
  ) {
    return false;
  }
  try {
    const url = new URL(link, window.location.href);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return false;
    }
    if (/^https?:/i.test(link)) {
      return !inner && /^https?:\/\/[^/]/i.test(link);
    }
    return url.origin === window.location.origin;
  } catch {
    return false;
  }
}

function LinkRender(props: LinkValue) {
  const { uid } = useParams<{ uid: string }>();
  const label = String(props.title || props.link || "");
  if (!isSafeTableLink(props.link, props.inner)) {
    return <>{label}</>;
  }
  if (props.inner) {
    const link = generateURLWithParameters(
      window.location,
      props.link.startsWith("/")
        ? `/testplan/${uid}${props.link}`
        : `/testplan/${uid}/${props.link}`
    );
    return <Link to={link}>{label}</Link>;
  } else {
    return (
      <a
        rel="noreferrer"
        href={props.link}
        target={props.new_window ? "_blank" : "_self"}
      >
        {label}
      </a>
    );
  }
}

// The cell of link.
class TableLogLinkCell implements TableCell {
  value: string;

  constructor(public cell: LinkValue) {
    this.value = cell.title || cell.link || "";
  }

  render() {
    return <LinkRender {...this.cell} />;
  }

  compare(linkB: TableCell): number {
    if (linkB instanceof TableLogLinkCell) {
      return this.value >= linkB.value ? 1 : -1;
    } else {
      return this.value >= String(linkB) ? 1 : -1;
    }
  }
  getValue() {
    return this.value;
  }
}

// The cell of formattedValue.
class FormattedValueCell implements TableCell {
  constructor(public cell: FormattedValue) {}

  render() {
    return <>{this.cell.display}</>;
  }
  compare(valueB: TableCell): number {
    if (valueB instanceof FormattedValueCell) {
      return _.gte(this.cell.value, valueB.cell.value) ? 1 : -1;
    } else {
      return _.gte(this.cell.value, String(valueB)) ? 1 : -1;
    }
  }
  getValue() {
    return this.cell.display;
  }
}

// The cell of default data type
class DefaultCell implements TableCell {
  constructor(public cell: Scalar) {}

  render() {
    return <>{this.cell}</>;
  }
  compare(cellB: TableCell): number {
    return _.gte(this.cell, cellB.cell) ? 1 : -1;
  }
  getValue() {
    return this.cell;
  }
}

/**
 * Factory to create TableLog cell based on the values in ag-grid.
 *
 * @param {object} cellValue
 * @returns {object}
 * @private
 */
function tableLogCellType(cellValue: TableCellValue): TableCell {
  if (!_.isNil(cellValue) && typeof cellValue === "object") {
    switch (cellValue.type) {
      case "link":
        return new TableLogLinkCell(cellValue);
      case "formattedValue":
        return new FormattedValueCell(cellValue);
      default:
        break;
    }
  }
  return new DefaultCell(cellValue);
}

function baseTableCellStyle(params: CellClassParams<MatchRow>) {
  const isValueRow = params.data?.ev === "Value";

  let cellStyle: CellStyle = {};

  if (isValueRow) {
    cellStyle["borderBottomColor"] = "#827878";
  }

  return cellStyle;
}

/**
 * Function to add styling to table cells with conditions based on their values.
 *
 * @param {Array} params
 * @returns {object}
 * @private
 */
function tableCellStyle(params: CellClassParams<MatchRow>) {
  let cellStyle = baseTableCellStyle(params);
  const isCellFailed = params.data?.passed[params.colDef.field ?? ""] === false;

  if (isCellFailed) {
    cellStyle["color"] = "red";
    cellStyle["fontWeight"] = "bold";
  }

  return cellStyle;
}

function ignoredTableCellStyle(params: CellClassParams<MatchRow>) {
  let cellStyle = baseTableCellStyle(params);
  cellStyle["color"] = "grey";
  cellStyle["fontStyle"] = "italic";
  return cellStyle;
}

function tableLogCellRender(cell: ICellRendererParams) {
  const tableCell = tableLogCellType(cell.value);
  return tableCell.render();
}

function tableLogComparator(valueA: TableCellValue, valueB: TableCellValue) {
  const a = tableLogCellType(valueA);
  const b = tableLogCellType(valueB);
  return a.compare(b);
}

export function processCellForClipboard(param: ProcessCellForExportParams) {
  const tableCell = tableLogCellType(param.value);
  return tableCell.getValue();
}

/**
 * Function to prepare the column definitions for TableLog assertions.
 *
 * @param {Array} columns
 * @returns {object}
 *  {
 *    title: string,
 *    field: string,
 *    cellStyle: object,
 *    headerStyle: object,
 *  }
 * @private
 */

export function prepareTableLogColumnDefs(
  columns: string[],
  display_index?: boolean
) {
  let columnDefs: ColDef[] = display_index
    ? [
        {
          headerName: "ID",
          field: "id",
          pinned: "left",
          resizable: true,
          suppressSizeToFit: true,
          width: 75,
          filterParams: { excelMode: "windows" },
        },
      ]
    : [];

  columns.forEach((column) => {
    columnDefs.push({
      headerName: column,
      field: column,
      filterParams: { excelMode: "windows" },
      cellRenderer: tableLogCellRender,
      comparator: tableLogComparator,
    });
  });

  return columnDefs;
}

/**
 * Prepare the row data of TableLog assertions.
 *
 * @param {Array} indexes - indexes of the rows
 * @param {Array} table - the table itself as an array of objects where the keys
 *  are the column titles
 * @param {Array} columns - column titles
 * @returns {Array}
 * @private
 */
export function prepareTableLogRowData(
  indexes: number[],
  table: TableCellValue[][],
  columns: string[],
  display_index?: boolean
) {
  let rowData: TableRow[] = [];

  indexes.forEach((index) => {
    let row = columns.reduce<TableRow>((accumulator, column, idx) => {
      // Array.isArray(table[index])
      accumulator[column] = table[index][idx];
      return accumulator;
    }, {});
    if (display_index) row["id"] = index;

    rowData.push(row);
  });

  return rowData;
}

function isIgnoredColumn(
  column: string,
  included_columns?: string[] | null,
  excluded_columns?: string[] | null
) {
  return (
    (excluded_columns && _.includes(excluded_columns, column)) ||
    (included_columns && !_.includes(included_columns, column))
  );
}

/**
 * Prepare the column definitions for TableMatch assertion.
 *
 * @param {Array} columns
 * @returns {Array}
 * @private
 */
export function prepareTableMatchColumnDefs(
  columns: string[],
  included_columns?: string[] | null,
  excluded_columns?: string[] | null
) {
  let columnDefs: ColDef[] = [
    {
      headerName: "ID",
      field: "id",
      pinned: "left",
      resizable: true,
      suppressSizeToFit: true,
      width: 75,
      filterParams: { excelMode: "windows" },
      cellStyle: tableCellStyle,
    },
    {
      headerName: "Expected/Value",
      field: "ev",
      pinned: "left",
      resizable: true,
      suppressSizeToFit: true,
      width: 125,
      filterParams: { excelMode: "windows" },
      cellStyle: tableCellStyle,
    },
  ];

  columns.forEach((column) => {
    columnDefs.push({
      headerName: column,
      field: column,
      filterParams: { excelMode: "windows" },
      cellStyle: isIgnoredColumn(column, included_columns, excluded_columns)
        ? ignoredTableCellStyle
        : tableCellStyle,
      headerClass: isIgnoredColumn(column, included_columns, excluded_columns)
        ? css(styles.ignored_column)
        : undefined,
    });
  });
  return columnDefs;
}

/**
 * Prepare the row data of TableMatch assertion.
 *
 * @param {Array} data - the table itself as an array of objects where the keys
 * are the column titles
 * @param {Array} columns - column titles
 * @returns {Array}
 * @private
 */
export function prepareTableRowData(data: TableMatchLine[], columns: string[]) {
  let rowData: MatchRow[] = [];

  data.forEach((line) => {
    const [index, data, diff, errors, extra] = line;

    let passed: Record<string, boolean> = {};

    let expectedRow = columns.reduce<TableRow>((accumulator, column, index) => {
      // the value of diff[column] might be a boolean type false.
      if (Object.hasOwn(diff, column)) {
        accumulator[column] = diff[column];
        passed[column] = false;
      } else if (errors[column]) {
        accumulator[column] = errors[column];
        passed[column] = false;
      } else if (extra[column]) {
        accumulator[column] = extra[column];
        passed[column] = true;
      } else {
        accumulator[column] = data[index];
        passed[column] = true;
      }

      return accumulator;
    }, {});

    rowData.push({ ...expectedRow, id: index, ev: "Expected", passed });

    let valueRow = columns.reduce<TableRow>((accumulator, column, index) => {
      accumulator[column] = data[index];

      return accumulator;
    }, {});

    rowData.push({ ...valueRow, id: index, ev: "Value", passed });
  });

  return rowData;
}

/**
 * Prepare the column definitions for ColumnContain assertion.
 *
 * @param {string} column - name of the column
 * @returns {Array}
 * @private
 */
export function prepareTableColumnContainColumnDefs(column: string): ColDef[] {
  const cellStyleFn = (params: CellClassParams<ColumnContainRow>) => {
    return !params.data?.passed ? { color: "red", fontWeight: "bold" } : null;
  };
  return [
    {
      headerName: "ID",
      field: "id",
      pinned: "left",
      resizable: true,
      suppressSizeToFit: true,
      width: 75,
      filterParams: { excelMode: "windows" },
      cellStyle: cellStyleFn,
    },
    {
      headerName: column,
      field: "value",
      resizable: true,
      suppressSizeToFit: true,
      filterParams: { excelMode: "windows" },
      cellStyle: cellStyleFn,
    },
  ];
}

/**
 * Prepare the row data of ColumnContain assertion.
 *
 * @param {Array} data
 * @param {Array} values
 * @returns {Array}
 * @private
 */
export function prepareTableColumnContainRowData(
  data: ColumnContainLine[],
  values: Scalar[]
) {
  return data.map((line): ColumnContainRow => {
    const [index, value, passed] = line;

    return {
      id: index,
      expected: values,
      value: value,
      passed: passed,
    };
  });
}

/**
 * Prepare the text display before the table for ColumnContain assertions.
 * The text is the values that are checked against the table.
 *
 * @param values
 * @returns {Array}
 * @private
 */
export function prepareTableColumnContainPreText(values: Scalar[]) {
  return values
    .map((value): React.ReactNode => JSON.stringify(value))
    .reduce((prev, curr) => [prev, ", ", curr]);
}

const styles = StyleSheet.create({
  ignored_column: {
    fontStyle: "italic",
  },
});
