import React, { useState } from "react";
import Popover from "@material-ui/core/Popover";
import Typography from "@material-ui/core/Typography";
import { makeStyles } from "@material-ui/core/styles";
import { INDENT_MULTIPLIER } from "./../../../Common/defaults";
import type { DictCell, DictRowData } from "./dictAssertionUtils";

export interface DictCellRendererProps {
  value?: DictCell | null;
  data?: DictRowData;
  colDef?: { field?: string };
  tooltip?: React.ReactNode;
}

const useStyles = makeStyles((theme) => ({
  popover: {
    pointerEvents: "none",
  },
  paper: {
    padding: theme.spacing(1),
    maxWidth: "25em",
    overflowY: "hidden",
  },
  typography: {
    fontSize: "small",
  },
}));

/**
 * Custom cell renderer component used by DictLog and DictMatch assertions.
 *
 * It renders the cells with the following content:
 *
 * {icon} {mainText} {subText}
 *
 * Where:
 *  - icon is an info logo for custom,
 *  - mainText is the main data of the cell, it can be a key or a value,
 *  - subText is the type of the value in subscript and
 */
export default function DictCellRenderer(props: DictCellRendererProps) {
  const classes = useStyles();
  const [anchorEl, setAnchorEl] = useState<Element | null>(null);
  const open = Boolean(anchorEl);

  if (!props.value) {
    return null;
  }

  let mainText = props.value.value;
  let subText;
  let indentStyle: React.CSSProperties = {};

  if (props.colDef?.field === "key") {
    const descriptor = props.data?.descriptor;
    if (descriptor?.isListKey && mainText) {
      subText = "list";
    }
    if (descriptor?.indent) {
      const indent = descriptor.indent * INDENT_MULTIPLIER;
      indentStyle.marginLeft = `${indent}rem`;
    }
  } else {
    subText = props.value.type;
  }

  return (
    <div style={indentStyle}>
      <span
        style={{ userSelect: "all" }}
        onMouseEnter={(event) => {
          if (props.tooltip) {
            setAnchorEl(event.currentTarget);
          }
        }}
        onMouseLeave={() => {
          setAnchorEl(null);
        }}
      >
        {mainText}
      </span>
      <sub>{subText}</sub>
      <Popover
        id="mouse-over-popover"
        className={classes.popover}
        classes={{
          paper: classes.paper,
        }}
        open={open}
        anchorEl={anchorEl}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "top",
          horizontal: "left",
        }}
        onClose={() => {
          setAnchorEl(null);
        }}
        disableRestoreFocus
      >
        <Typography className={classes.typography}>
          <>{props.tooltip}</>
        </Typography>
      </Popover>
    </div>
  );
}
