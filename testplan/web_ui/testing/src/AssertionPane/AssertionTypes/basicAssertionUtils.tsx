import React, { Fragment } from "react";
import { hashCode } from "../../Common/utils";
import type { Assertion } from "../../Common/types";
import { GREEN, RED } from "../../Common/defaults";
import _ from "lodash";
import Linkify from "linkify-react";

/** @module basicAssertionUtils */

/**
 * Content required to render a basic assertion. The content is rendered by the
 * BasicAssertion component, refer to that component for a diagram of how each
 * content section is displayed.
 */
type AssertionContent = Record<
  | "preTitle"
  | "preContent"
  | "leftTitle"
  | "rightTitle"
  | "leftContent"
  | "rightContent"
  | "postTitle"
  | "postContent",
  React.ReactNode
>;

type Basic<Type extends string, Fields = unknown> = Assertion & {
  type: Type;
  first?: unknown;
  second?: unknown;
} & Fields;

type Key = string | number;
type Slice = [
  slice: string,
  comparisonIndices: number[],
  mismatchIndices: number[],
  ...rest: unknown[]
];

type MessageData = Basic<"Log" | "Fail", { message?: string | null }>;
type EqualData = Basic<
  "Equal",
  { type_actual?: string; type_expected?: string }
>;
type ComparisonData = Basic<
  "Greater" | "GreaterEqual" | "Less" | "LessEqual",
  { label: string }
>;
type IsCloseData = Basic<
  "IsClose",
  { label: string; rel_tol: number; abs_tol: number }
>;
type ContainData = Basic<
  "Contain" | "NotContain",
  { member: Key; container: string }
>;
type LineDiffData = Basic<"LineDiff", { delta: string[] }>;
type ExceptionData = Basic<
  "ExceptionRaised" | "ExceptionNotRaised",
  { expected_exceptions: string[]; raised_exception: string[] }
>;
type SlicesData = Basic<
  "EqualSlices" | "EqualExcludeSlices",
  { data: Slice[]; expected: unknown[]; actual: unknown[] }
>;
type KeyCheckData = Basic<
  "DictCheck" | "FixCheck",
  {
    has_keys: Key[];
    has_keys_diff: Key[];
    absent_keys: Key[];
    absent_keys_diff: Key[];
  }
>;
type RawData = Basic<"RawAssertion", { content: string }>;

export type BasicData =
  | MessageData
  | EqualData
  | ComparisonData
  | IsCloseData
  | ContainData
  | LineDiffData
  | ExceptionData
  | SlicesData
  | KeyCheckData
  | RawData
  | Basic<"NotEqual" | "IsTrue" | "IsFalse">;

/**
 * Prepare the content for the Log assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for Log assertion
 * @private
 */
function prepareLogContent(
  assertion: MessageData,
  defaultContent: AssertionContent
): AssertionContent {
  let decodedMsg = null;

  if (assertion.message !== undefined) {
    decodedMsg = (
      <Linkify
        options={{
          target: "_blank",
          validate: {
            url: (value: string) => /^https?:\/\//.test(value),
          },
        }}
      >
        {assertion.message}
      </Linkify>
    );
  }

  const preContent = <pre>{decodedMsg}</pre>;

  return {
    ...defaultContent,
    preContent: preContent,
    leftTitle: null,
    rightTitle: null,
  };
}

/**
 * Prepare the content for the Equal assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for Equal assertion
 * @private
 */
function prepareEqualContent(
  assertion: EqualData,
  defaultContent: AssertionContent
): AssertionContent {
  let leftContent;
  let rightContent;
  if (
    assertion.type_actual === "str" &&
    assertion.type_expected === "str" &&
    !assertion.passed
  ) {
    const actual = String(assertion.first);
    const expected = String(assertion.second);
    const shortLength = Math.min(actual.length, expected.length);
    let diffPosition;
    for (diffPosition = 0; diffPosition < shortLength; diffPosition++) {
      if (actual[diffPosition] !== expected[diffPosition])
        break;
    }

    leftContent = [
      <span key="diffLeftEq" style={{ color: GREEN }}>
        {expected.substring(0, diffPosition)}
      </span>,
      <span
        key="diffLeftNe"
        style={{ color: RED, fontWeight: "bold", textDecoration: "underline" }}
      >
        {expected.substring(diffPosition, expected.length)}
      </span>,
    ];
    rightContent = [
      <span key="diffrightEq" style={{ color: GREEN }}>
        {actual.substring(0, diffPosition)}
      </span>,
      <span
        key="diffrightNe"
        style={{ color: RED, fontWeight: "bold", textDecoration: "underline" }}
      >
        {actual.substring(diffPosition, actual.length)}
      </span>,
    ];
  } else {
    leftContent = _.isNil(assertion.second) ? "" : String(assertion.second);
    rightContent = _.isNil(assertion.first) ? "" : String(assertion.first);
  }

  return {
    ...defaultContent,
    leftContent: <pre>{leftContent}</pre>,
    rightContent: <pre>{rightContent}</pre>,
  };
}

/**
 * Prepare the content for the NotEqual assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for NotEqual assertion
 * @private
 */
function prepareNotEqualContent(
  assertion: BasicData,
  defaultContent: AssertionContent
): AssertionContent {
  let leftContent;
  let rightContent;

  leftContent = _.isNil(assertion.second) ? "" : String(assertion.second);
  rightContent = _.isNil(assertion.first) ? "" : String(assertion.first);

  const prefix = <span>&lt;not&gt; </span>;

  return {
    ...defaultContent,
    leftContent: (
      <pre>
        {prefix}
        {leftContent}
      </pre>
    ),
    rightContent: <pre>{rightContent}</pre>,
  };
}

/**
 * Prepare the content for comparison assertions (lessThan,
 * greaterThan etc.).
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for comparison assertion
 * @private
 */
function prepareComparisonContent(
  assertion: ComparisonData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = (
    <span>
      value {assertion.label}{" "}
      {_.isNil(assertion.second) ? "" : String(assertion.second)}
    </span>
  );

  return {
    ...defaultContent,
    leftContent: leftContent,
  };
}

/**
 * Prepare the content for the IsClose assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for IsClose assertion
 * @private
 */
function prepareIsCloseContent(
  assertion: IsCloseData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = (
    <span>
      value {assertion.label}{" "}
      {_.isNil(assertion.second) ? "" : String(assertion.second)}
      &nbsp;within rel_tol={assertion.rel_tol} or abs_tol={assertion.abs_tol}
    </span>
  );

  return {
    ...defaultContent,
    leftContent: leftContent,
  };
}

/**
 * Prepare the content for the IsTrue assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for IsTrue assertion
 * @private
 */
function prepareIsTrueContent(
  assertion: BasicData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = <span>value is True</span>;
  const rightContent = <span>{assertion.passed ? `True` : `False`}</span>;

  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: rightContent,
  };
}

/**
 * Prepare the content for the IsFalse assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for IsFalse assertion
 * @private
 */
function prepareIsFalseContent(
  assertion: BasicData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = <span>value is False</span>;
  const rightContent = <span>{assertion.passed ? `False` : `True`}</span>;

  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: rightContent,
  };
}

/**
 * Prepare the content for the Fail assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for Fail assertion
 * @private
 */
function prepareFailContent(
  assertion: MessageData,
  defaultContent: AssertionContent
): AssertionContent {
  let decodedMsg = null;

  if (assertion.message !== undefined) {
    decodedMsg = (
      <Linkify
        options={{
          target: "_blank",
          validate: {
            url: (value: string) => /^https?:\/\//.test(value),
          },
        }}
      >
        {assertion.message}
      </Linkify>
    );
  }

  const preContent = <pre>{decodedMsg}</pre>;

  return {
    ...defaultContent,
    preContent: preContent,
    leftTitle: null,
    rightTitle: null,
    leftContent: null,
    rightContent: null,
  };
}

/**
 * Prepare the content for the Contain assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for Contain assertion
 * @private
 */
function prepareContainContent(
  assertion: ContainData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = <span>{assertion.member} &lt;in&gt; value</span>;
  const rightContent = <span>{assertion.container}</span>;
  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: rightContent,
  };
}

/**
 * Prepare the content for the NotContain assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for NotContain assertion
 * @private
 */
function prepareNotContainContent(
  assertion: ContainData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = <span>{assertion.member} &lt;not in&gt; value</span>;
  const rightContent = <span>{assertion.container}</span>;

  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: rightContent,
  };
}

/**
 * Prepare the content for the LineDiff assertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for LineDiff assertion
 * @private
 */
function prepareLineDiffContent(
  assertion: LineDiffData,
  defaultContent: AssertionContent
): AssertionContent {
  const uid = hashCode(JSON.stringify(assertion));
  const leftContent = (
    <span>
      {assertion.delta.map((line, index) => {
        return (
          <span
            key={"LineDiffleftContent" + uid + index}
            style={{ whiteSpace: "pre" }}
          >
            {line}
          </span>
        );
      })}
    </span>
  );
  const leftTitle = (
    <span>{!assertion.passed ? "Differences:" : "No differences."}</span>
  );

  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: null,
    leftTitle: leftTitle,
    rightTitle: null,
  };
}

/*
 * Prepare the content for the ExceptionRaised and ExceptionNotRaised
 * assertions.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for exception assertion
 * @private
 */
function prepareExceptionContent(
  assertion: ExceptionData,
  defaultContent: AssertionContent
): AssertionContent {
  const leftContent = <span>{assertion.expected_exceptions}</span>;
  const rightContent = (
    <span>
      {assertion.raised_exception[0]} (value: {assertion.raised_exception[1]})
    </span>
  );
  const leftTitle = <span>Expected exceptions:</span>;
  const rightTitle = <span>Raised exceptions:</span>;

  return {
    ...defaultContent,
    leftContent: leftContent,
    rightContent: rightContent,
    leftTitle: leftTitle,
    rightTitle: rightTitle,
  };
}

/**
 * Prepare the content for the EqualSlices and EqualExcludesSlices
 * assertions.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for equal slices assertion
 * @private
 */
function prepareEqualSlicesContent(
  assertion: SlicesData,
  defaultContent: AssertionContent
): AssertionContent {
  const preTitle = <span>Slices:</span>;
  const preContent = (
    <Fragment>
      <span style={{ whiteSpace: "pre" }}>
        {assertion.data.map((slice) => slice[0]).join("\n")}
      </span>
      <hr />
    </Fragment>
  );
  const leftContent = (
    <span>[{prepareSliceLists(assertion.expected, assertion.data)}]</span>
  );
  const rightContent = (
    <span>[{prepareSliceLists(assertion.actual, assertion.data)}]</span>
  );
  const leftTitle = <span>Expected:</span>;
  const rightTitle = <span>Value:</span>;

  return {
    ...defaultContent,
    preTitle: preTitle,
    preContent: preContent,
    leftContent: leftContent,
    rightContent: rightContent,
    leftTitle: leftTitle,
    rightTitle: rightTitle,
  };
}

/**
 * Return a list of span components that wrap the elements of the list.
 * Each element is colored:
 *  - green if it falls in the slice and it matches the expected value,
 *  - red if it falls in the slice and it does not match the expected value or
 *  - black if it does not fall in the slice.
 *
 * @param {Array} list - List of items in the string/array.
 * @param {object} data - Object containing the status of each element.
 * @returns {Array}
 * @private
 */
function prepareSliceLists(list: unknown[], data: Slice[]) {
  const comparisonIndices = data.reduce<number[]>((accumulator, line) => {
    accumulator.push(...line[1]);
    return accumulator;
  }, []);

  const mismatchIndices = data.reduce<number[]>((accumulator, line) => {
    accumulator.push(...line[2]);
    return accumulator;
  }, []);

  list = list.length > 1 ? list : String(list[0] ?? "").split("");

  return list
    .map((key, index): React.ReactNode => (
      <span
        key={`slice_${list.join()}_${index}`}
        style={{
          color:
            mismatchIndices.indexOf(index) >= 0
              ? "red"
              : comparisonIndices.indexOf(index) >= 0
              ? "green"
              : "black",
        }}
      >
        {JSON.stringify(key)}
      </span>
    ))
    .reduce((prev, curr) => [prev, ", ", curr]);
}

/**
 * Prepare the content for the DictCheck and FixCheck assertions.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for dict match assertion
 * @private
 */
function prepareDictCheckContent(
  assertion: KeyCheckData,
  defaultContent: AssertionContent
): AssertionContent {
  const preContent = (
    <span>
      Existence check: [
      {_.isEmpty(assertion.has_keys)
        ? ""
        : assertion.has_keys
            .map((key, index): React.ReactNode => (
              <span
                style={{
                  color:
                    assertion.has_keys_diff.indexOf(key) >= 0 ? "red" : "black",
                }}
                key={`check_${key}_${index}`}
              >
                {JSON.stringify(key)}
              </span>
            ))
            .reduce((prev, curr) => [prev, ", ", curr])}
      ]
      <br />
      Absence check: [
      {_.isEmpty(assertion.absent_keys)
        ? ""
        : assertion.absent_keys
            .map((key, index): React.ReactNode => (
              <span
                style={{
                  color:
                    assertion.absent_keys_diff.indexOf(key) >= 0
                      ? "red"
                      : "black",
                }}
                key={`check_${key}_${index}`}
              >
                {JSON.stringify(key)}
              </span>
            ))
            .reduce((prev, curr) => [prev, ", ", curr])}
      ]
    </span>
  );

  return {
    ...defaultContent,
    preContent: preContent,
    leftTitle: null,
    rightTitle: null,
  };
}

/**
 * Prepare the content for the RawAssertion.
 * @param {object} assertion
 * @param {AssertionContent} defaultContent
 * @return {AssertionContent} Content for dict match assertion
 * @private
 */
function prepareRawAssertionContent(
  assertion: RawData,
  defaultContent: AssertionContent
): AssertionContent {
  const preContent = <pre>{assertion.content}</pre>;

  return {
    ...defaultContent,
    preContent: preContent,
    leftTitle: null,
    rightTitle: null,
  };
}

/**
 * Prepare the contents of the BasicAssertion component.
 *
 * @param {object} assertion
 * @returns {AssertionContent} Content for the assertion based on its type.
 * @public
 */
function prepareBasicContent(assertion: BasicData) {
  // Default content for a basic assertion. Specific assertion types will
  // modify this content.
  const defaultContent: AssertionContent = {
    preTitle: null,
    preContent: null,
    leftTitle: "Expected:",
    rightTitle: "Value:",
    leftContent: _.isNil(assertion.second) ? "" : String(assertion.second),
    rightContent: _.isNil(assertion.first) ? "" : String(assertion.first),
    postTitle: null,
    postContent: null,
  };

  // Fan out to the relevant function to prepare content for each assertion
  // type.
  switch (assertion.type) {
    case "Log":
      return prepareLogContent(assertion, defaultContent);

    case "Equal":
      return prepareEqualContent(assertion, defaultContent);

    case "NotEqual":
      return prepareNotEqualContent(assertion, defaultContent);

    case "Greater":
    case "GreaterEqual":
    case "Less":
    case "LessEqual":
      return prepareComparisonContent(assertion, defaultContent);

    case "IsClose":
      return prepareIsCloseContent(assertion, defaultContent);

    case "IsTrue":
      return prepareIsTrueContent(assertion, defaultContent);

    case "IsFalse":
      return prepareIsFalseContent(assertion, defaultContent);

    case "Fail":
      return prepareFailContent(assertion, defaultContent);

    case "Contain":
      return prepareContainContent(assertion, defaultContent);

    case "NotContain":
      return prepareNotContainContent(assertion, defaultContent);

    case "LineDiff":
      return prepareLineDiffContent(assertion, defaultContent);

    case "ExceptionRaised":
    case "ExceptionNotRaised":
      return prepareExceptionContent(assertion, defaultContent);

    case "EqualSlices":
    case "EqualExcludeSlices":
      return prepareEqualSlicesContent(assertion, defaultContent);

    case "DictCheck":
    case "FixCheck":
      return prepareDictCheckContent(assertion, defaultContent);

    case "RawAssertion":
      return prepareRawAssertionContent(assertion, defaultContent);

    default:
      return defaultContent;
  }
}

export { prepareBasicContent };
