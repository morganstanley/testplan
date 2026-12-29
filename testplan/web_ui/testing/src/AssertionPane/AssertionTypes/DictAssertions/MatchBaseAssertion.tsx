import React, { useState } from "react";
import DictBaseAssertion from "./DictBaseAssertion";
import DictButtonGroup from "./DictButtonGroup";
import DictCellRenderer from "./DictCellRenderer";
import FixCellRenderer from "./FixCellRenderer";
import {
  prepareDictColumnDefs,
  prepareDictRowData,
  sortFlattenedJSON,
  dictCellStyle,
  preprocessDictRows,
  type EncodedDictRow,
} from "./dictAssertionUtils";
import type { AssertionProps } from "../../types";
import { SORT_TYPES, FILTER_OPTIONS } from "../../../Common/defaults";

const CELL_RENDERER = Object.freeze({
  fix: FixCellRenderer,
  dict: DictCellRenderer,
});

export type DictMatchProps = AssertionProps<{ comparison: EncodedDictRow[] }>;

/**
 * Base assertion used to render dict and fix match assertions.
 */
export default function MatchBaseAssertion(
  props: DictMatchProps & { matchType: "fix" | "dict" }
) {
  const flattenedDict = preprocessDictRows(props.assertion.comparison, true);
  const sortedByStatusDict = sortFlattenedJSON(
    flattenedDict,
    0,
    false,
    true
  );
  const columns = prepareDictColumnDefs(
    dictCellStyle,
    CELL_RENDERER[props.matchType],
    true
  );

  const [rowData, setRowData] = useState(sortedByStatusDict);

  const buttonGroup = (
    <DictButtonGroup
      sortTypeList={[
        SORT_TYPES.ALPHABETICAL,
        SORT_TYPES.REVERSE_ALPHABETICAL,
        SORT_TYPES.BY_STATUS,
        SORT_TYPES.NONE,
      ]}
      filterOptionList={[
        FILTER_OPTIONS.FAILURES_ONLY,
        FILTER_OPTIONS.EXCLUDE_IGNORABLE,
      ]}
      flattenedDict={flattenedDict}
      setRowData={setRowData}
      defaultSortType={SORT_TYPES.BY_STATUS}
      defaultFilterOptions={[]}
    />
  );

  return (
    <DictBaseAssertion
      buttons={buttonGroup}
      columns={columns}
      rows={prepareDictRowData(rowData)}
    />
  );
}
