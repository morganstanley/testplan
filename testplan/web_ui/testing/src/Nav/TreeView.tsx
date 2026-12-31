import React, { useContext, useEffect } from "react";
import _ from "lodash";
import base64url from "base64url";
import TreeView from "@material-ui/lab/TreeView";
import ExpandMoreIcon from "@material-ui/icons/ExpandMore";
import ChevronRightIcon from "@material-ui/icons/ChevronRight";
import TreeItem from "@material-ui/lab/TreeItem";
import { css, StyleSheet } from "aphrodite";
import Column from "./Column";
import NavEntry from "./NavEntry";
import InteractiveNavEntry from "./InteractiveNavEntry";
import {
  applyAllFilters,
  computeUnstableCount,
  computeFailedCount,
  getEntryUrl,
} from "./navUtils";
import type { NavListProps } from "./navUtils";
import type { ReportEntry, ReportItem, Status } from "../Common/types";
import { CATEGORIES, MEDIUM_GREY } from "../Common/defaults";
import { NavLink } from "react-router-dom";
import TagList from "./TagList";
import { makeStyles } from "@material-ui/core/styles";
import { calcExecutionTime, calcElapsedTime } from "../Common/utils";
import { isReportLeaf } from "../Report/reportUtils";

interface TreeViewProps extends NavListProps {
  selected: ReportItem[];
  /** Entry uid to be focused */
  selectedUid: string | null;
}

interface TreeProps
  extends Omit<
    TreeViewProps,
    "width" | "handleColumnResizing" | "selectedUid"
  > {
  doubleClickCallback: (nodeId: string) => void;
}

type NodeProps = Omit<TreeProps, "displayEmpty" | "displaySkipped"> & {
  entry: ReportEntry;
};

const SelectionContext = React.createContext({
  setSelectedElement: (element: Element | null) => {},
  transitionFinishedCallback: () => {},
});

const selectionToExpandIds = (selection: ReportItem[]) => {
  const uids = selection.at(-2)?.uids || [];
  const expansion = _.map(uids, (value, i, c) =>
    _.join(c.slice(0, i + 1), "/")
  );
  return expansion;
};

const TreeViewNav = (props: TreeViewProps) => {
  const [expanded, setExpanded] = React.useState<string[] | null>(null);
  const [lastSelection, setLastSelection] = React.useState<ReportItem[]>([]);
  const [selectedElement, setSelectedElement] = React.useState<Element | null>(
    null
  );
  const [transitionFinished, setTransitionFinished] = React.useState(true);
  const [hasInitialized, setHasInitialized] = React.useState(false);

  React.useEffect(() => {
    const newSelection = !_.isEqualWith(
      lastSelection,
      props.selected,
      (s1, s2) => {
        if (s1.uid && s2.uid) {
          return s1.uid === s2.uid;
        }
      }
    );

    if (newSelection) {
      const expansion = selectionToExpandIds(props.selected);
      const newExpanded = _.union(expanded, expansion);
      if (!expanded || newExpanded.length > expanded.length) {
        // some transition will start to reveal the new selection
        setTransitionFinished(false);
        setExpanded(newExpanded);
      }
      setLastSelection(props.selected);
    }
  }, [lastSelection, props.selected, expanded, selectedElement]);

  const transitionFinishedCallback = () => {
    setTransitionFinished(true);
  };

  React.useEffect(() => {
    if (!hasInitialized && selectedElement && transitionFinished) {
      selectedElement.scrollIntoView?.({ block: "nearest" });
      setHasInitialized(true);
    }
  }, [selectedElement, transitionFinished, hasInitialized]);

  const handleToggle = (event: unknown, nodeIds: string[]) => {
    setExpanded(nodeIds);
  };

  const handleDoubleClick = (nodeId: string) => {
    setExpanded(_.xor(expanded, [nodeId]));
  };

  return (
    <>
      <Column
        width={props.width}
        handleColumnResizing={props.handleColumnResizing}
      >
        <SelectionContext.Provider
          value={{ setSelectedElement, transitionFinishedCallback }}
        >
          <TreeView
            selected={
              props.selected.at(-1)?.uids?.join("/") || props.selectedUid || ""
            }
            expanded={expanded || []}
            className={css(styles.treeView)}
            disableSelection={true}
            defaultCollapseIcon={<ExpandMoreIcon />}
            defaultExpandIcon={<ChevronRightIcon />}
            onNodeToggle={handleToggle}
            {...(props.interactive
              ? { onScroll: () => setHasInitialized(true) }
              : {})}
          >
            {
              <Tree
                {...(props.interactive ? { key: props.selectedUid } : {})}
                interactive={props.interactive}
                entries={props.entries}
                displayEmpty={props.displayEmpty}
                displaySkipped={props.displaySkipped}
                filter={props.filter}
                url={props.url}
                displayTags={props.displayTags}
                displayTime={props.displayTime}
                doubleClickCallback={handleDoubleClick}
                handleClick={props.handleClick}
                envCtrlCallback={props.envCtrlCallback}
                selected={props.selected}
              />
            }
          </TreeView>
        </SelectionContext.Provider>
      </Column>
    </>
  );
};

export default TreeViewNav;

const Tree = (props: TreeProps) => {
  const entries = filterEntries(
    props.filter,
    props.entries,
    props.displayEmpty,
    props.displaySkipped
  );
  return (
    <>
      {entries.map((entry) => (
        <Node
          interactive={props.interactive}
          key={entry.uids ? entry.uids.join("/") : entry.hash || entry.uid}
          displayTags={props.displayTags}
          displayTime={props.displayTime}
          entries={props.entries}
          filter={props.filter}
          url={props.url}
          entry={entry}
          doubleClickCallback={props.doubleClickCallback}
          handleClick={props.handleClick}
          envCtrlCallback={props.envCtrlCallback}
          selected={props.selected}
        />
      ))}
    </>
  );
};

const filterEntries = (
  filter: Status[] | null,
  entries: ReportEntry[],
  displayEmpty: boolean,
  displaySkipped: boolean
): ReportEntry[] => {
  let filteredEntries = applyAllFilters(
    filter,
    entries,
    displayEmpty,
    displaySkipped
  );
  return filteredEntries.map((entry) =>
    filterEntriesOfEntry(entry, filter, displayEmpty, displaySkipped)
  );
};

const filterEntriesOfEntry = (
  entry: ReportEntry,
  filter: Status[] | null,
  displayEmpty: boolean,
  displaySkipped: boolean
): ReportEntry => {
  if (!isReportLeaf(entry)) {
    return {
      ...entry,
      entries: filterEntries(
        filter,
        entry.entries,
        displayEmpty,
        displaySkipped
      ),
    };
  }
  return entry;
};

const Node = (props: NodeProps) => {
  const ref = React.createRef<HTMLLIElement>();
  const { setSelectedElement, transitionFinishedCallback } =
    useContext(SelectionContext);

  const linkTo = getEntryUrl(
    props.url,
    props.entry._originalUids || props.entry.uids,
    props.interactive ? base64url : undefined
  );
  const tags =
    props.displayTags && props.entry.tags ? (
      <TagList entryName={props.entry.name} tags={props.entry.tags} />
    ) : null;
  const treeViewClasses = getTreeViewStyles();
  const isLeaf = isReportLeaf(props.entry);
  const nodeId = props.entry.uids
    ? props.entry.uids.join("/")
    : props.entry.uid;

  const isSelected = props.selected.at(-1)?.uid === props.entry.uid;

  useEffect(() => {
    if (isSelected) {
      setSelectedElement(ref.current?.firstElementChild ?? null);
    }
  });

  return (
    <TreeItem
      classes={{
        root: treeViewClasses.root,
        content: treeViewClasses.content,
        iconContainer: treeViewClasses.iconContainer,
        label: treeViewClasses.label,
      }}
      nodeId={nodeId}
      key={props.entry.hash || props.entry.uid}
      onLabelClick={(event) => {
        event.preventDefault();
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (!isLeaf) {
          props.doubleClickCallback(nodeId);
        }
      }}
      label={
        <NavLink
          className={css(styles.leafNode)}
          key={props.entry.hash || props.entry.uid}
          to={linkTo}
          draggable={false}
        >
          {tags}
          {createNavEntry(props, props.entry)}
        </NavLink>
      }
      ref={ref}
      TransitionProps={{
        onEntered: transitionFinishedCallback,
      }}
    >
      {continueTreeBranch(props, props.entry)}
    </TreeItem>
  );
};

const continueTreeBranch = (props: NodeProps, entry: ReportEntry) => {
  return !isReportLeaf(entry)
    ? entry.entries.map((entry) => (
        <Node
          interactive={props.interactive}
          key={entry.uids ? entry.uids.join("/") : entry.hash || entry.uid}
          displayTags={props.displayTags}
          displayTime={props.displayTime}
          entries={props.entries}
          filter={props.filter}
          url={props.url}
          entry={entry}
          doubleClickCallback={props.doubleClickCallback}
          handleClick={props.handleClick}
          envCtrlCallback={props.envCtrlCallback}
          selected={props.selected}
        />
      ))
    : null;
};

const createNavEntry = (props: NodeProps, entry: ReportEntry) => {
  if (props.interactive) {
    return (
      <InteractiveNavEntry
        key={entry.hash || entry.uid}
        name={!isReportLeaf(entry) && entry.part ? entry.uid : entry.name}
        description={entry.description}
        status={entry.status}
        runtime_status={entry.runtime_status}
        envStatus={entry.env_status}
        type={entry.category}
        caseCountPassed={entry.counter?.passed}
        caseCountUnstable={computeUnstableCount(entry.counter)}
        caseCountFailed={computeFailedCount(entry.counter)}
        handleClick={(e, action) => props.handleClick?.(e, entry, action)}
        envCtrlCallback={(e, action) =>
          props.envCtrlCallback?.(e, entry, action)
        }
        suiteRelated={entry.category === CATEGORIES.synthesized}
        action={entry.action}
        executionTime={calcExecutionTime(entry)}
        setupTime={calcElapsedTime(entry.timer?.setup)}
        teardownTime={calcElapsedTime(entry.timer?.teardown)}
        displayTime={props.displayTime}
      />
    );
  } else {
    return (
      <NavEntry
        name={entry.name}
        description={entry.description}
        status={entry.status}
        type={entry.category}
        caseCountPassed={entry.counter?.passed}
        caseCountUnstable={computeUnstableCount(entry.counter)}
        caseCountFailed={computeFailedCount(entry.counter)}
        executionTime={calcExecutionTime(entry)}
        setupTime={calcElapsedTime(entry.timer?.setup)}
        teardownTime={calcElapsedTime(entry.timer?.teardown)}
        displayTime={props.displayTime}
      />
    );
  }
};

const getTreeViewStyles = makeStyles({
  root: {
    "& > .MuiTreeItem-content": {
      paddingLeft: "5px",
      paddingRight: "5px",
    },
    "&.Mui-selected > .MuiTreeItem-content": {
      backgroundColor: MEDIUM_GREY,
    },
    "&.Mui-selected > .MuiTreeItem-content > .MuiTreeItem-label": {
      backgroundColor: MEDIUM_GREY,
    },
    "&.Mui-selected > .MuiTreeItem-content:hover > .MuiTreeItem-label": {
      backgroundColor: MEDIUM_GREY,
    },
    "&:focus > .MuiTreeItem-content .MuiTreeItem-label": {
      backgroundColor: "rgba(0,0,0,0)",
    },
    "&.Mui-selected > .MuiTreeItem-content .MuiTreeItem-label:hover, .MuiTreeItem-root.Mui-selected:focus > .MuiTreeItem-content .MuiTreeItem-label":
      {
        backgroundColor: MEDIUM_GREY,
      },
  },

  content: {
    "&:hover": {
      backgroundColor: MEDIUM_GREY,
    },
  },

  iconContainer: {
    cursor: "pointer",
  },

  label: {
    padding: "5px 0px",
    overflow: "hidden",
    "&:hover": {
      backgroundColor: MEDIUM_GREY,
    },
  },
});

const styles = StyleSheet.create({
  treeView: {
    overflowY: "auto",
    overflowX: "hidden",
    height: "100%",
    "::-webkit-scrollbar": {
      width: "6px",
    },
    "::-webkit-scrollbar-thumb": {
      backgroundColor: "rgba(0, 0, 0, 0.2)",
      borderRadius: "3px",
    },
    "::-webkit-scrollbar-thumb:hover": {
      backgroundColor: "rgba(0, 0, 0, 0.4)",
    },
  },

  leafNode: {
    textDecoration: "none",
    color: "#495057",
  },
});
