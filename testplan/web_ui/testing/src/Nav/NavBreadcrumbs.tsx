import _ from "lodash";
import React, { useEffect, useRef, useState } from "react";
import Avatar from "@material-ui/core/Avatar";
import Button from "@material-ui/core/Button";
import Grow from "@material-ui/core/Grow";
import Paper from "@material-ui/core/Paper";
import Popper from "@material-ui/core/Popper";
import MenuItem from "@material-ui/core/MenuItem";
import MenuList from "@material-ui/core/MenuList";
import ClickAwayListener from "@material-ui/core/ClickAwayListener";
import { makeStyles } from "@material-ui/core/styles";
import { useHistory } from "react-router-dom";
import { library } from "@fortawesome/fontawesome-svg-core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faHome } from "@fortawesome/free-solid-svg-icons";
import {
  LIGHT_GREY,
  MEDIUM_GREY,
  BLACK,
  CATEGORY_ICONS,
  STATUS_CATEGORY,
} from "../Common/defaults";
import { statusStyles } from "../Common/Styles";
import type { ReportItem } from "../Common/types";
import { isReportLeaf } from "../Report/reportUtils";
import {
  computeUnstableCount,
  computeFailedCount,
  getEntryUrl,
} from "./navUtils";

library.add(faHome);

const useStyles = makeStyles({
  navBreadcrumbs: {
    top: "2.5em",
    borderTop: "solid 1px rgba(0, 0, 0, 0.1)",
    borderBottom: "solid 1px rgba(0, 0, 0, 0.1)",
    zIndex: 300,
    display: "block",
    height: "34px",
    width: "100%",
    backgroundColor: LIGHT_GREY,
  },
  breadcrumbContainer: {
    listStyle: "none",
    padding: 0,
    margin: 0,
    height: "32px",
    width: "100%",
    display: "flex",
    overflow: "hidden",
  },
  homeIcon: {
    color: BLACK,
  },
  breadcrumbMenu: {
    height: "32px",
    fontSize: "small",
    paddingLeft: "30px",
    paddingTop: "5px",
    paddingBottom: "5px",
    textDecoration: "none",
    textTransform: "none",
    borderRadius: 0,
    "&:before": {
      content: "' '",
      display: "block",
      width: 0,
      height: 0,
      borderTop: "20px solid transparent",
      borderBottom: "20px solid transparent",
      borderLeft: `12px solid ${LIGHT_GREY}`,
      position: "absolute",
      top: "50%",
      marginTop: "-20px",
      left: "100%",
      zIndex: 500,
    },
    "&:after": {
      content: "' '",
      display: "block",
      width: 0,
      height: 0,
      borderTop: "20px solid transparent",
      borderBottom: "20px solid transparent",
      borderLeft: `12px solid ${MEDIUM_GREY}`,
      position: "absolute",
      top: "50%",
      marginTop: "-20px",
      marginLeft: "1px",
      left: "100%",
      zIndex: 475,
    },
    "&:hover": {
      backgroundColor: MEDIUM_GREY,
      transition: "none",
    },
    "&:hover:before": {
      borderLeftColor: MEDIUM_GREY,
      transition: "none",
    },
  },
  breadcrumbMenuButton: {
    backgroundColor: LIGHT_GREY,
  },
  breadcrumbName: {
    display: "-webkit-box",
    maxWidth: "70vh",
    overflow: "hidden",
    textOverflow: "ellipsis",
    wordBreak: "break-all",
    "-webkit-line-clamp": 1,
    "-webkit-box-orient": "vertical",
  },
  link: {
    textDecoration: "none",
    "&:hover": {
      textDecoration: "none",
    },
    display: "inherit",
    width: "100%",
  },
  avatar: {
    height: "20px",
    width: "20px",
    lineHeight: "20px",
    fontSize: "10px",
    display: "inline-block",
    marginRight: "10px",
    textAlign: "center",
  },
  ..._.mapValues(statusStyles, ({ color }) => ({ color })),
});

/**
 * Render a horizontal menu of all the currently selected entries.
 */
const NavBreadcrumbs = (props: {
  /** Nav breadcrumb entries to be displayed */
  entries: ReportItem[];
  url: string;
  uidEncoder?: (uid: string) => string;
}) => {
  const classes = useStyles();
  const [nextOpenItem, setNextOpenItem] = useState<string | null>(null);
  const history = useHistory();

  let breadcrumbMenus;
  if (props.entries.length > 0) {
    breadcrumbMenus = [
      <li key="breadcrumbMenuHome">
        <Button
          className={`${classes.breadcrumbMenu} ${classes.breadcrumbMenuButton}`}
          disableRipple={true}
          style={{ paddingLeft: "10px" }}
          onClick={() => {
            history.push(
              getEntryUrl(
                props.url,
                props.entries[0].uids?.slice(0, 1),
                props.uidEncoder
              )
            );
            setNextOpenItem(null);
          }}
        >
          <FontAwesomeIcon
            key="breadcrumbMenuHomeIcon"
            icon="home"
            title="Home"
            className={classes.homeIcon}
          />
        </Button>
      </li>,
    ];
    props.entries.forEach((entry, index, selected) => {
      breadcrumbMenus.push(
        <li key={`breadcrumbMenu${entry.category}${index}`}>
          <BreadcrumbMenu
            current={entry}
            key={entry.hash || entry.uid}
            uidEncoder={props.uidEncoder}
            url={props.url}
            isOpen={nextOpenItem === entry.uid}
            handleNextOpenItem={setNextOpenItem}
            nextSelectedUid={
              selected.length > index + 1 ? selected[index + 1].uid : null
            }
          />
        </li>
      );
    });
  }

  return (
    <div className={classes.navBreadcrumbs}>
      <ul className={classes.breadcrumbContainer}>{breadcrumbMenus}</ul>
    </div>
  );
};

const MenuEntry = ({ entry }: { entry: ReportItem }) => {
  const classes = useStyles();

  return (
    <>
      <Avatar className={classes.avatar}>
        {entry.category && CATEGORY_ICONS[entry.category]}
      </Avatar>
      <span
        className={`${classes[STATUS_CATEGORY[entry.status]]} ${
          classes.breadcrumbName
        }`}
      >
        {entry.name}
      </span>
      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
      <span className={classes.passed}>{entry.counter?.passed}</span>
      <span className={classes.unknown}>/</span>
      <span className={classes.unstable}>
        {computeUnstableCount(entry.counter)}
      </span>
      <span className={classes.unknown}>/</span>
      <span className={classes.failed}>
        {computeFailedCount(entry.counter)}
      </span>
    </>
  );
};

const BreadcrumbMenu = (props: {
  current: ReportItem;
  url: string;
  uidEncoder?: (uid: string) => string;
  isOpen: boolean;
  handleNextOpenItem: (uid: string | null) => void;
  nextSelectedUid: string | null;
}) => {
  const [open, setOpen] = React.useState(false);
  const prevOpen = useRef(open);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const classes = useStyles();
  const history = useHistory();

  const handleToggle = () => {
    setOpen((prevOpen) => !prevOpen);
  };

  const handleClose = (event: React.MouseEvent<Document>) => {
    if (anchorRef.current?.contains(event.target as Node)) {
      return;
    }
    props.handleNextOpenItem(null);
    setOpen(false);
  };

  const handleOnClickMenu = (url: string) => {
    return () => {
      if (open) {
        history.push(url);
      }
      handleToggle();
    };
  };

  const handleOnClickItem = (url: string, uid: string) => {
    return () => {
      history.push(url);
      props.handleNextOpenItem(uid);
      handleToggle();
    };
  };

  useEffect(() => {
    if (prevOpen.current === true && open === false) {
      anchorRef.current?.focus();
    }
    prevOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (props.isOpen) {
      handleToggle();
    }
  }, [props.isOpen]);

  const menuId = `breadcrumbMenu${props.current.category}`;

  const menuButton = (
    <Button
      ref={anchorRef}
      aria-controls={open ? menuId : undefined}
      aria-haspopup="true"
      onClick={handleOnClickMenu(
        getEntryUrl(props.url, props.current.uids, props.uidEncoder)
      )}
      disableRipple={true}
      className={`${classes.breadcrumbMenu} ${classes.breadcrumbMenuButton} ${
        classes[STATUS_CATEGORY[props.current.status]]
      }`}
    >
      <MenuEntry entry={props.current} />
    </Button>
  );

  let menuPopper = null;

  const options: ReportItem[] = isReportLeaf(props.current)
    ? []
    : props.current.entries;

  if (!isReportLeaf(props.current)) {
    menuPopper = (
      <Popper
        open={open}
        anchorEl={anchorRef.current}
        placement="bottom-start"
        role={undefined}
        transition
        disablePortal
      >
        {({ TransitionProps }) => (
          <Grow
            {...TransitionProps}
            style={{ transformOrigin: "center bottom" }}
          >
            <Paper style={{ maxHeight: "50vh", overflow: "auto" }}>
              <ClickAwayListener onClickAway={handleClose}>
                <MenuList
                  key={props.current.hash || props.current.uid}
                  autoFocusItem={open}
                  variant="selectedMenu"
                  id={menuId}
                >
                  {options.map((option) => {
                    const toLink = getEntryUrl(
                      props.url,
                      option.uids,
                      props.uidEncoder
                    );
                    return (
                      <MenuItem
                        key={option.hash || option.uid}
                        className={classes.breadcrumbMenu}
                        onClick={handleOnClickItem(toLink, option.uid)}
                        selected={props.nextSelectedUid === option.uid}
                        style={
                          props.nextSelectedUid === option.uid
                            ? { backgroundColor: MEDIUM_GREY }
                            : undefined
                        }
                      >
                        <MenuEntry entry={option} />
                      </MenuItem>
                    );
                  })}
                </MenuList>
              </ClickAwayListener>
            </Paper>
          </Grow>
        )}
      </Popper>
    );
  }

  return (
    <>
      {menuButton}
      {menuPopper}
    </>
  );
};

export default NavBreadcrumbs;
