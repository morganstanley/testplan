/**
 * EmptyReport: Render an empty report skeleton and display an error message.
 * Used as the default option when no other report URL filter is matched.
 */
import React from "react";
import { StyleSheet, css } from "aphrodite";

import Message from "../Common/Message";
import Toolbar from "../Toolbar/Toolbar";
import { COLUMN_WIDTH, EXPAND_STATUS } from "../Common/defaults";

const EmptyReport = ({ message }: { message?: string }) => {
  const centerPane = <Message message={message || "404: Page Not Found"} />;

  const noop = () => undefined;

  return (
    <div className={css(styles.emptyReport)}>
      <Toolbar
        filterBoxWidth={`${COLUMN_WIDTH}em`}
        expandStatus={EXPAND_STATUS.DEFAULT}
        updateExpandStatusFunc={noop}
        handleNavFilter={noop}
        updateFilterFunc={noop}
        updateTagsDisplayFunc={noop}
      />
      <div
        style={{
          display: "flex",
          flex: "1",
          overflowY: "auto",
        }}
      >
        {centerPane}
      </div>
    </div>
  );
};

const styles = StyleSheet.create({ emptyReport: {} });

export default EmptyReport;
