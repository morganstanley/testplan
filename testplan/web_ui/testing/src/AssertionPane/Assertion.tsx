import type { ComponentType, ReactElement } from "react";
import { Card, CardBody, Collapse } from "reactstrap";
import { css, StyleSheet } from "aphrodite";
import { useAtomValue } from "jotai";

import { ErrorBoundary } from "../Common/ErrorBoundary";
import BasicAssertion from "./AssertionTypes/BasicAssertion";
import MarkdownAssertion from "./AssertionTypes/MarkdownAssertion";
import CodeLogAssertion from "./AssertionTypes/CodeLogAssertion";
import TableLogAssertion from "./AssertionTypes/TableAssertions/TableLogAssertion";
import TableMatchAssertion from "./AssertionTypes/TableAssertions/TableMatchAssertion";
import ColumnContainAssertion from "./AssertionTypes/TableAssertions/ColumnContainAssertion";
import DictLogAssertion from "./AssertionTypes/DictAssertions/DictLogAssertion";
import FixLogAssertion from "./AssertionTypes/DictAssertions/FixLogAssertion";
import DictMatchAssertion from "./AssertionTypes/DictAssertions/DictMatchAssertion";
import DictMatchAllAssertion from "./AssertionTypes/DictAssertions/DictMatchAllAssertion";
import FixMatchAssertion from "./AssertionTypes/DictAssertions/FixMatchAssertion";
import FixMatchAllAssertion from "./AssertionTypes/DictAssertions/FixMatchAllAssertion";
import NotImplementedAssertion from "./AssertionTypes/NotImplementedAssertion";
import AssertionHeader from "./AssertionHeader";
import AssertionGroup from "./AssertionGroup";
import { BASIC_ASSERTION_TYPES } from "../Common/defaults";
import XYGraphAssertion from "./AssertionTypes/GraphAssertions/XYGraphAssertion";
import DiscreteChartAssertion from "./AssertionTypes/GraphAssertions/DiscreteChartAssertion";
import TimelineChartAssertion from "./AssertionTypes/GraphAssertions/TimelineChartAssertion";
import SummaryBaseAssertion from "./AssertionSummary";
import AttachmentAssertion from "./AssertionTypes/AttachmentAssertions";
import PlotlyAssertion from "./AssertionTypes/PlotlyAssertion";
import AttachedDirAssertion from "./AssertionTypes/AttachedDirAssertion";
import {
  RegexAssertion,
  RegexMatchLineAssertion,
} from "./AssertionTypes/RegexAssertions";
import LogfileMatchAssertion from "./AssertionTypes/LogfileMatchAssertion";
import { EXPAND_STATUS, type ExpandStatus } from "../Common/defaults";
import XMLCheckAssertion from "./AssertionTypes/XMLCheckAssertion";
import FlowChartAssertion from "./AssertionTypes/FlowChartAssertion";
import { showStatusIconsPreference } from "../UserSettings/UserSettings";
import type { AssertionProps } from "./types";

type AssertionComponent = ComponentType<AssertionProps>;

/**
 * Component to render one assertion.
 */
function Assertion({
  assertion,
  displayPath,
  expand,
  filter,
  index,
  uid,
  reportUid,
  toggleExpand,
  hideType,
}: AssertionProps & {
  uid: string;
  expand: ExpandStatus;
  toggleExpand: () => void;
  hideType?: boolean;
}) {
  /**
   * Get the component object of the assertion.
   * Returns null if the assertion is not implemented.
   */
  const assertionComponent = (
    assertionType: string
  ): AssertionComponent | null => {
    let graphAssertion;
    if (assertion.graph_type === "Timeline") {
      graphAssertion = TimelineChartAssertion;
    } else if (assertion.discrete_chart) {
      graphAssertion = DiscreteChartAssertion;
    } else {
      graphAssertion = XYGraphAssertion;
    }

    const assertionMap = {
      TableLog: TableLogAssertion,
      TableMatch: TableMatchAssertion,
      TableDiff: TableMatchAssertion,
      ColumnContain: ColumnContainAssertion,
      DictLog: DictLogAssertion,
      DictMatch: DictMatchAssertion,
      DictMatchAll: DictMatchAllAssertion,
      FixLog: FixLogAssertion,
      FixMatch: FixMatchAssertion,
      FixMatchAll: FixMatchAllAssertion,
      Graph: graphAssertion,
      Attachment: AttachmentAssertion,
      MatPlot: AttachmentAssertion,
      Markdown: MarkdownAssertion,
      CodeLog: CodeLogAssertion,
      Plotly: PlotlyAssertion,
      Directory: AttachedDirAssertion,
      RegexMatch: RegexAssertion,
      RegexMatchNotExists: RegexAssertion,
      RegexSearch: RegexAssertion,
      RegexSearchNotExists: RegexAssertion,
      RegexFindIter: RegexAssertion,
      RegexMatchLine: RegexMatchLineAssertion,
      XMLCheck: XMLCheckAssertion,
      LogfileMatch: LogfileMatchAssertion,
      FlowChart: FlowChartAssertion,
    } as Record<string, AssertionComponent>;
    if (assertionMap[assertionType]) {
      return assertionMap[assertionType];
    } else if (BASIC_ASSERTION_TYPES.indexOf(assertionType) >= 0) {
      return BasicAssertion as AssertionComponent;
    }
    return null;
  };

  let isAssertionGroup = false;
  let content: ReactElement;
  switch (assertion.type) {
    case "Group":
      isAssertionGroup = true;
      content = (
        <AssertionGroup
          assertionGroupUid={uid}
          entries={assertion.entries ?? []}
          filter={filter}
          reportUid={reportUid}
          displayPath={displayPath}
        />
      );
      break;
    case "Summary":
      content = (
        <SummaryBaseAssertion
          assertion={assertion}
          assertionGroupUid={uid}
          filter={filter}
        />
      );
      break;
    default: {
      const AssertionTypeComponent = assertionComponent(assertion.type);
      if (AssertionTypeComponent) {
        content = (
          <AssertionTypeComponent
            assertion={assertion}
            index={index}
            filter={filter}
            reportUid={reportUid}
          />
        );
      } else {
        content = <NotImplementedAssertion />;
      }
    }
  }
  let showStatusIcons = useAtomValue(showStatusIconsPreference);

  return (
    <Card className={css(styles.card)}>
      <AssertionHeader
        assertion={assertion}
        uid={uid}
        toggleExpand={toggleExpand}
        displayPath={displayPath}
        showStatusIcons={showStatusIcons}
        hideType={hideType}
      />
      <Collapse
        isOpen={expand === EXPAND_STATUS.EXPAND}
        className={css(styles.collapseDiv)}
        style={{ paddingRight: isAssertionGroup ? undefined : "1.25rem" }}
      >
        <ErrorBoundary>
          <CardBody
            className={css(
              isAssertionGroup ? styles.groupCardBody : styles.assertionCardBody
            )}
          >
            {expand === EXPAND_STATUS.EXPAND ? content : null}
          </CardBody>
        </ErrorBoundary>
      </Collapse>
    </Card>
  );
}

const styles = StyleSheet.create({
  assertionCardBody: {
    padding: ".5rem .75rem",
    fontSize: "13px",
    fontFamily: "monospace",
  },

  groupCardBody: {
    padding: "0rem",
  },

  card: {
    margin: ".5rem 0rem .5rem .5rem",
    border: "0px",
  },

  collapseDiv: {
    paddingLeft: "1.25rem",
  },
});

export default Assertion;
