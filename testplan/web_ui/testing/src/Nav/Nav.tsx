import React from "react";
import NavList from "./NavList";
import TreeViewNav from "./TreeView";
import {
  GetSelectedUid,
  GetNavEntries,
  GetInteractiveNavEntries,
} from "./navUtils";
import type { NavListProps } from "./navUtils";
import type { ReportItem, TestplanReport } from "../Common/types";
import { useAtomValue } from "jotai";
import {
  hideEmptyTestcasesPreference,
  hideSkippedTestcasesPreference,
  useTreeViewPreference,
} from "../UserSettings/UserSettings";

interface NavProps
  extends Pick<
    NavListProps,
    | "interactive"
    | "handleColumnResizing"
    | "filter"
    | "displayTags"
    | "displayTime"
    | "handleClick"
    | "envCtrlCallback"
    | "url"
  > {
  navListWidth: string;
  /** Testplan report */
  report: TestplanReport | null;
  /** Selected navigation entries. */
  selected: ReportItem[];
}

/**
 * Nav component:
 *   * render breadcrumbs menu.
 *   * render list menu.
 *   * handle clicking through menus, tracking what has been selected.
 *   * auto select entries if the list is empty or has 1 entry.
 *   * Adds extra buttons for running testcases interactively and controlling
 *     environments.
 */
const Nav = (props: NavProps) => {
  const useTreeView = useAtomValue(useTreeViewPreference);
  const displayEmpty = !useAtomValue(hideEmptyTestcasesPreference);
  const displaySkipped = !useAtomValue(hideSkippedTestcasesPreference);

  if (useTreeView && !props.interactive) {
    const navEntries = props.report ? props.report.entries : [];
    return (
      <TreeViewNav
        interactive={false}
        width={props.navListWidth}
        entries={navEntries}
        handleColumnResizing={props.handleColumnResizing}
        filter={props.filter}
        displayEmpty={displayEmpty}
        displaySkipped={displaySkipped}
        displayTags={props.displayTags}
        displayTime={props.displayTime}
        selected={props.selected}
        selectedUid={GetSelectedUid(props.selected)}
        url={props.url}
      />
    );
  } else if (!useTreeView && !props.interactive) {
    const navEntries = GetNavEntries(props.selected);
    return (
      <NavList
        interactive={false}
        width={props.navListWidth}
        entries={navEntries}
        handleColumnResizing={props.handleColumnResizing}
        filter={props.filter}
        displayEmpty={displayEmpty}
        displaySkipped={displaySkipped}
        displayTags={props.displayTags}
        displayTime={props.displayTime}
        handleClick={props.handleClick}
        envCtrlCallback={props.envCtrlCallback}
        url={props.url}
      />
    );
  } else if (useTreeView && props.interactive) {
    const navEntries = props.report ? props.report.entries : [];
    return (
      <TreeViewNav
        interactive={true}
        width={props.navListWidth}
        entries={navEntries}
        handleColumnResizing={props.handleColumnResizing}
        filter={null}
        displayEmpty={true}
        displaySkipped={true}
        displayTags={false}
        displayTime={props.displayTime}
        selected={props.selected}
        selectedUid={GetSelectedUid(props.selected)}
        handleClick={props.handleClick}
        envCtrlCallback={props.envCtrlCallback}
        url={props.url}
      />
    );
  } else {
    const navEntries = GetInteractiveNavEntries(props.selected);
    return (
      <NavList
        interactive={true}
        width={props.navListWidth}
        entries={navEntries}
        handleColumnResizing={props.handleColumnResizing}
        filter={null}
        displayEmpty={true}
        displaySkipped={true}
        displayTags={false}
        displayTime={props.displayTime}
        handleClick={props.handleClick}
        envCtrlCallback={props.envCtrlCallback}
        url={props.url}
      />
    );
  }
};

export default Nav;
