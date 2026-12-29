import React, { useContext } from "react";
import Assertion from "../../Assertion";
import { AssertionContext } from "../../../Common/context";
import { ErrorBoundary } from "../../../Common/ErrorBoundary";
import { EXPAND_STATUS, type ExpandStatus } from "../../../Common/defaults";
import type { AssertionProps } from "../../types";
import type { EncodedDictRow } from "./dictAssertionUtils";

const MATCH_ASSERTION_TYPE = Object.freeze({
  fix: "FixMatch",
  dict: "DictMatch",
});

interface MatchResult {
  description: string;
  passed: boolean;
  comparison: EncodedDictRow[];
  comparison_index?: number;
}

export type DictMatchAllProps = AssertionProps<{ matches: MatchResult[] }>;

/**
 * Base assertion used to render dict and fix match assertions.
 */
export default function MatchAllBaseAssertion(
  props: DictMatchAllProps & { matchType: "fix" | "dict" }
) {
  const assertionStatus = useContext(AssertionContext);

  const description = props.assertion.description;

  const filter = props.filter || [];
  const showPassed = filter.includes("passed");
  const showFailed = filter.some((s) => s === "failed" || s === "error");
  const matchPassFilter =
    showPassed && !showFailed
      ? (c: MatchResult) => c.passed !== false
      : showFailed && !showPassed
      ? (c: MatchResult) => c.passed !== true
      : () => true;

  const matches = props.assertion.matches
    .filter((comparison) => matchPassFilter(comparison))
    .map((match, matchIndex) => {
      // Determine expand status for one comparison
      let expand: ExpandStatus;
      const assertionKey = `${props.reportUid}_${props.index}_${matchIndex}`;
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
            match.passed === false
              ? EXPAND_STATUS.EXPAND
              : EXPAND_STATUS.COLLAPSE;
        }
      }

      const assertion = {
        type: MATCH_ASSERTION_TYPE[props.matchType],
        description: match.description,
        passed: match.passed,
        comparison: match.comparison,
        inGroup: true,
      };

      if (description && assertion.description.startsWith(description)) {
        assertion.description =
          assertion.description.slice(description.length + 1);
      }

      return (
        <ErrorBoundary>
          <Assertion
            key={assertionKey}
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
            index={matchIndex}
            displayPath={props.displayPath}
            reportUid={props.reportUid}
            hideType={true}
          />
        </ErrorBoundary>
      );
    });
  return <>{matches}</>;
}
