import React, { useContext } from "react";
import { AssertionContext } from "../Common/context";
import { EXPAND_STATUS, type ExpandStatus } from "../Common/defaults";
import Assertion from "./Assertion";
import { ErrorBoundary } from "../Common/ErrorBoundary";
import type { Assertion as AssertionData } from "../Common/types";

interface AssertionGroupProps {
  entries: AssertionData[];
  assertionGroupUid: string;
  filter?: string[] | null;
  displayPath?: boolean;
  reportUid?: string | null;
}

/**
 * A component that wraps the rendered assertions. It is also the point where
 * recursion begins for grouped assertions.
 */
const AssertionGroup = (props: AssertionGroupProps) => {
  const assertionStatus = useContext(AssertionContext);

  const filter = props.filter || [];
  const showPassed = filter.includes("passed");
  const showFailed = filter.some((s) => s === "failed" || s === "error");
  const assertionPassFilter =
    showPassed && !showFailed
      ? (a: AssertionData) => a.passed !== false
      : showFailed && !showPassed
      ? (a: AssertionData) => a.passed !== true
      : () => true;

  const assertions = props.entries
    .filter((assertion) => assertionPassFilter(assertion))
    .map((assertion, index) => {
      // Determine expand status for one assertion
      let expand: ExpandStatus;
      const assertionKey = `${props.assertionGroupUid}_${index}`;
      if (
        typeof assertionStatus.assertions[assertionKey] !== "undefined" &&
        assertionStatus.assertions[assertionKey].time >
          assertionStatus.globalExpand.time
      ) {
        expand = assertionStatus.assertions[assertionKey].status;
      } else {
        if (assertionStatus.globalExpand.status !== EXPAND_STATUS.DEFAULT) {
          expand = assertionStatus.globalExpand.status;
        } else {
          expand =
            assertion.passed === false
              ? EXPAND_STATUS.EXPAND
              : EXPAND_STATUS.COLLAPSE;
        }
      }

      return (
        <ErrorBoundary
          key={`error-boundary-${assertionKey}`}>
          <Assertion
            key={`assertion-${assertionKey}`}
            uid={assertionKey}
            assertion={assertion}
            expand={expand}
            toggleExpand={() => {
              assertionStatus.updateAssertionStatus(
                [assertionKey],
                expand === EXPAND_STATUS.EXPAND
                  ? EXPAND_STATUS.COLLAPSE
                  : EXPAND_STATUS.EXPAND
              );
            }}
            index={index}
            filter={props.filter}
            displayPath={props.displayPath}
            reportUid={props.reportUid}
          />
        </ErrorBoundary>
      );
    });
  return <>{assertions}</>;
};

export default AssertionGroup;
