/**
 * Navigation utility functions.
 */
import React, { type MouseEvent, type ReactNode } from "react";
import { ListGroup, ListGroupItem } from "reactstrap";
import { css } from "aphrodite";
import _ from "lodash";
import { NavLink } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import TagList from "./TagList";
import Column from "./Column";
import CommonStyles, { statusStyles } from "../Common/Styles";
import { STATUS_CATEGORY } from "../Common/defaults";
import { navStyles } from "../Common/Styles";
import {
  generateURLWithParameters,
  formatShortDuration,
} from "../Common/utils";
import type {
  Counter,
  ReportEntry,
  ReportItem,
  RuntimeStatus,
  Status,
  TestGroupEntry,
} from "../Common/types";
import { generateSelectionPath } from "../Report/path";
import { isReportLeaf } from "../Report/reportUtils";

export interface NavListProps {
  interactive?: boolean;
  width: string;
  /** Nav list entries to be displayed */
  entries: ReportEntry[];
  /** Function to handle Nav list resizing */
  handleColumnResizing: (width: string) => void;
  /** Statuses to show, null for all */
  filter: Status[] | null;
  /** Flag to display empty testcase on navbar */
  displayEmpty: boolean;
  /** Flag to display skipped testcase on navbar */
  displaySkipped: boolean;
  /** Flag to display tags on navbar */
  displayTags: boolean;
  /** Flag to display execution time on navbar */
  displayTime: boolean;
  /** Only in interactive mode */
  handleClick?: (
    event: MouseEvent,
    entry: ReportEntry,
    action: RuntimeStatus
  ) => void;
  /** Only in interactive mode */
  envCtrlCallback?: (
    event: MouseEvent,
    entry: ReportEntry,
    action: "start" | "stop"
  ) => void;
  /** Route path of the report */
  url: string;
}

/**
 * Get the link to an entry, with the current query.
 */
const getEntryUrl = (
  url: string,
  uids: string[] = [],
  uidEncoder: (uid: string) => string = _.identity
) =>
  generateURLWithParameters(
    window.location,
    generateSelectionPath(
      url,
      uids.map((uid) => uidEncoder(uid))
    )
  );

/**
 * Create the list entry buttons or a single button stating nothing can be
 * displayed.
 */
const CreateNavButtons = (
  props: Pick<
    NavListProps,
    | "filter"
    | "entries"
    | "displayEmpty"
    | "displaySkipped"
    | "displayTags"
    | "url"
  >,
  createEntryComponent: (entry: ReportEntry) => ReactNode,
  uidEncoder?: (uid: string) => string
) => {
  // Apply all filters to the entries.
  const filteredEntries = applyAllFilters(
    props.filter,
    props.entries,
    props.displayEmpty,
    props.displaySkipped
  );

  // Create buttons for each of the filtered entries.
  const navButtons = filteredEntries.map((entry, entryIndex) => {
    const tags =
      props.displayTags && entry.tags ? (
        <TagList entryName={entry.name} tags={entry.tags} />
      ) : null;

    const tabIndex = entryIndex + 1;
    const cssClass = [
      navStyles.navButton,
      navStyles.navButtonInteract,
      CommonStyles.unselectable,
    ];
    const cssActiveClass = [...cssClass, navStyles.navButtonInteractFocus];

    const linkTo = getEntryUrl(props.url, entry.uids, uidEncoder);

    return (
      <ListGroupItem
        tabIndex={tabIndex}
        key={entry.hash || entry.uid}
        className={css(cssClass)}
        activeClassName={css(cssActiveClass)}
        tag={NavLink}
        to={linkTo}
        action
      >
        {tags}
        {createEntryComponent(entry)}
      </ListGroupItem>
    );
  });

  const navButtonsEmpty = (
    <ListGroupItem className={css(navStyles.navButton)}>
      No entries to display...
    </ListGroupItem>
  );

  return navButtons.length > 0 ? navButtons : navButtonsEmpty;
};

const nonEmptyEntry = (entry: ReportEntry) => {
  if (isReportLeaf(entry)) {
    return entry.entries !== null && entry.entries.length > 0;
  } else {
    return !!entry.counter && entry.counter.total > 0;
  }
};

const nonSkippedEntry = (entry: ReportEntry) => {
  return entry.status !== "skipped" || entry.status_override !== "skipped";
};

/**
 * Apply all filters to a list of entries
 *
 *  * Apply the status filter (array of statuses to include).
 *  * Filter out empty testcases if required.
 */
const applyAllFilters = (
  filter: Status[] | null,
  entries: ReportEntry[],
  displayEmpty: boolean,
  displaySkipped: boolean
) => {
  const filteredEntries = applyNamedFilter(entries, filter);
  let composedFilter = (entry: ReportEntry) => true;
  if (!displayEmpty) {
    composedFilter = nonEmptyEntry;
  }
  if (!displaySkipped) {
    const _composedFilter = composedFilter;
    composedFilter = (entry) =>
      _composedFilter(entry) && nonSkippedEntry(entry);
  }
  return filteredEntries.filter(composedFilter);
};

/**
 * Apply the named filter to a list of entries.
 *
 * @param filter - null means show all entries; empty array shows
 *   nothing; a non-empty array shows only entries (or descendants) whose
 *   status matches one of the values in the array.
 */

/**
 * Counter fields cover only these statuses. All others require tree recursion.
 */
const COUNTER_MAP: Partial<Record<Status, (c: Counter) => boolean>> = {
  passed: (c) => (c.passed || 0) > 0,
  failed: (c) => (c.failed || 0) > 0,
  error: (c) => (c.error || 0) > 0,
};

/**
 * Return true if `entry` itself, or any descendant entry, has a status that
 * is in `filterSet`.
 *
 * For statuses tracked by `counter` (passed/failed/error/incomplete) we use
 * the aggregated counter as a fast shortcut. For all other statuses (xfail,
 * xpass, xpass-strict, skipped, unknown …) we recurse into `entry.entries`.
 */
const entryMatchesFilter = (
  entry: ReportEntry,
  filterSet: Set<Status>
): boolean => {
  // 1. Direct status match
  if (filterSet.has(entry.status)) return true;

  // 2. Counter shortcuts for aggregated container nodes
  if (entry.counter) {
    for (const status of filterSet) {
      const check = COUNTER_MAP[status];
      if (check && check(entry.counter)) return true;
    }
  }

  // 3. Recurse into children for statuses not (fully) captured by the counter
  if (!isReportLeaf(entry) && !_.isEmpty(entry.entries)) {
    const needsRecurse = [...filterSet].some((s) => !COUNTER_MAP[s]);
    if (needsRecurse) {
      if (entry.entries.some((child) => entryMatchesFilter(child, filterSet)))
        return true;
    }
  }

  return false;
};

const applyNamedFilter = (entries: ReportEntry[], filter: Status[] | null) => {
  if (filter === null) {
    return entries;
  }
  if (filter.length === 0) {
    return [];
  }
  const filterSet = new Set(filter);
  return entries.filter((entry) => entryMatchesFilter(entry, filterSet));
};

/**
 * Return the UID of the currently selected entry, or null if there is no
 * entry selected.
 */
const GetSelectedUid = (selected: ReportItem[]) => {
  if (selected.length > 0) {
    return selected[selected.length - 1].uid;
  } else {
    return null;
  }
};

/**
 * Get the entries to present to a user in the navigation column. In general,
 * we present a list of the child entries of the currently selected report
 * node so that a user may click to drill down to the next level (e.g. from
 * MultiTest into a suite). As a special case, when a testcase is selected
 * we do not drill down any further and instead display all entries in the
 * suite that testcase belongs to.
 *
 * @param selected - Current selection hierarchy.
 * @return Report nodes to display in the navigation
 *                             column.
 */
const GetNavEntries = (selected: ReportItem[]): ReportEntry[] => {
  const selectedEntry = selected[selected.length - 1];

  if (!selectedEntry) {
    return [];
  } else if (isReportLeaf(selectedEntry)) {
    const suite = selected[selected.length - 2];

    // All testcases should belong to a suite, throw an error if we can't
    // find it.
    if (!suite || isReportLeaf(suite)) {
      throw new Error(
        "Could not find parent suite of testcase " + selectedEntry.name
      );
    }
    return suite.entries;
  } else {
    return selectedEntry.entries;
  }
};

const isParametrization = (entry: ReportEntry): entry is TestGroupEntry =>
  entry.category === "parametrization";

/**
 * Get the interavtive entries to present to a user in the navigation column.
 * Will check attributes of these entries and make changes to them if necessary.
 * For example, if several testcase entries belong to a testsuite which sets
 * attribute "strict_order" enabled, then the testcase entry should be disabled
 * unless all previous ones get execution results.
 *
 * @param selected - Current selection hierarchy.
 */
const GetInteractiveNavEntries = (selected: ReportItem[]) => {
  let selectedEntry = selected[selected.length - 1];

  if (!selectedEntry) {
    return [];
  }

  if (
    isReportLeaf(selectedEntry) ||
    selectedEntry.category === "parametrization"
  ) {
    selectedEntry = selected[selected.length - 2]; // move to testsuite entry
  }

  // If testsuite has `strict_order` attribute, UI will set enable/disable
  // status of testcase items to force user to run testcase one by one.
  if (
    selectedEntry.category === "testsuite" &&
    "strict_order" in selectedEntry &&
    selectedEntry.strict_order
  ) {
    let testcaseEntries: ReportEntry[] = []; // contains all testcase entries in testsuite
    selectedEntry.entries.forEach((childEntry) => {
      if (childEntry.category === "testcase") {
        testcaseEntries.push(childEntry);
      } else if (isParametrization(childEntry)) {
        childEntry.entries.forEach((entry) => {
          testcaseEntries.push(entry);
        });
      }
    });

    // To make all testcases run sequentially, in a test suite only the entry
    // next to the recently finished testcase have "play" button enabled.
    let idx = 0;
    while (idx < testcaseEntries.length) {
      if (testcaseEntries[idx].runtime_status !== "finished") {
        break;
      }
      ++idx;
    }
    if (idx > 0) {
      // at least one testcase already finished
      testcaseEntries.slice(0, idx).forEach((entry) => {
        entry.action = "prohibit";
      });
    }
    if (idx < testcaseEntries.length) {
      // at least one testcase is ready to run
      testcaseEntries[idx].action =
        testcaseEntries[idx].runtime_status === "running" ||
        testcaseEntries[idx].runtime_status === "resetting" ||
        testcaseEntries[idx].runtime_status === "waiting"
          ? "prohibit"
          : "play";
      testcaseEntries.slice(idx + 1).forEach((entry) => {
        entry.action = "prohibit";
      });
    }

    // Enable/disable status of "play" button of each parametrization group
    // entry depends on its child entries (the 1st child must be ready to run).
    selectedEntry.entries.forEach((childEntry) => {
      if (isParametrization(childEntry)) {
        childEntry.action = childEntry.entries.some(
          (entry) => entry.action === "play"
        )
          ? "play"
          : "prohibit";
      }
    });
  }

  return GetNavEntries(selected);
};

/**
 * Get the entries to display in the navigation breadcrumbs bar. Generally
 * this is just the selection hierarchy. As a special case, when a testcase
 * is selected, we only display up to the suite level in the breadcrumb bar.
 *
 * @param selected - Current selection hierarchy.
 * @return Report nodes to display in the breadcrumb bar.
 */
const GetNavBreadcrumbs = (selected: ReportItem[]) => {
  const selectedEntry = selected[selected.length - 1];
  if (!selectedEntry) {
    return [];
  } else if (isReportLeaf(selectedEntry)) {
    return selected.slice(0, selected.length - 1);
  } else {
    return selected;
  }
};

const GetNavColumn = (
  props: Pick<NavListProps, "width" | "handleColumnResizing">,
  navButtons: ReactNode
) => (
  <Column width={props.width} handleColumnResizing={props.handleColumnResizing}>
    <ListGroup className={css(navStyles.buttonList)}>{navButtons}</ListGroup>
  </Column>
);

const GetStatusIcon = (status: Status) => (
  <span className={css(navStyles.statusIcon)}>
    <FontAwesomeIcon
      title={status}
      size="sm"
      icon={statusStyles[STATUS_CATEGORY[status]].icon}
    />
  </span>
);

const generateNavTimeInfo = (
  setupTimeProp?: number | null,
  teardownTimeProp?: number | null,
  executionTimeProp?: number | null
) => {
  let totalTime = null;
  if (_.isNumber(executionTimeProp)) {
    totalTime = executionTimeProp;
    totalTime += _.isNumber(setupTimeProp) ? setupTimeProp : 0;
    totalTime += _.isNumber(teardownTimeProp) ? teardownTimeProp : 0;
  }

  const detailedTimeElement =
    _.isNumber(setupTimeProp) || _.isNumber(teardownTimeProp) ? (
      <span
        key={`nav-time-detailed-${setupTimeProp}-${executionTimeProp}-${teardownTimeProp}`}
        className={css(navStyles.entryIcon)}
        title="Setup / Execution / Teardown duration"
      >
        ({formatShortDuration(setupTimeProp)}/
        {formatShortDuration(executionTimeProp)}/
        {formatShortDuration(teardownTimeProp)})
      </span>
    ) : null;
  const totalTimeElement = _.isNumber(totalTime) ? (
    <span
      key={`nav-time-total-${totalTime}`}
      className={css(navStyles.entryIcon)}
      title="Total runtime"
    >
      {formatShortDuration(totalTime)}
    </span>
  ) : null;

  return [totalTimeElement, detailedTimeElement];
};

const computeUnstableCount = (counter?: Counter) =>
  (counter?.xpass || 0) + (counter?.xfail || 0) + (counter?.skipped || 0);

const computeFailedCount = (counter?: Counter) =>
  (counter?.failed || 0) +
  (counter?.error || 0) +
  (counter?.["xpass-strict"] || 0);

export {
  getEntryUrl,
  CreateNavButtons,
  generateNavTimeInfo,
  GetStatusIcon,
  GetSelectedUid,
  GetNavEntries,
  GetInteractiveNavEntries,
  GetNavBreadcrumbs,
  GetNavColumn,
  applyAllFilters,
  applyNamedFilter,
  computeUnstableCount,
  computeFailedCount,
};
