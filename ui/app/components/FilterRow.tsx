import React, { type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Tooltip } from "@dynatrace/strato-components/overlays";
import { InformationIcon, RefreshIcon } from "@dynatrace/strato-icons";
import { RangePicker, type DayRange } from "./RangePicker";
import { useAppContext } from "./../AppContext";

interface Props {
  /** filter controls, left aligned */
  children: ReactNode;
  /** data source notes, shown on hover of the info icon */
  info: ReactNode;
  range: DayRange;
  onRangeChange: (range: DayRange) => void;
  onRefresh: () => void;
  loading: boolean;
}

/**
 * Filter row shared by all pages: filters on the left, info, time range and refresh on the right. Rendered into the
 * page header (below the app header) so it stays in place while the content scrolls.
 */
export const FilterRow = ({
  children,
  info,
  range,
  onRangeChange,
  onRefresh,
  loading,
}: Props) => {
  const { filterSlot } = useAppContext();
  if (!filterSlot) return null;
  return createPortal(
    <Flex
      gap={8}
      alignItems="center"
      flexWrap="nowrap"
      style={{
        padding: 8,
        }}
    >
      <Flex
        gap={8}
        alignItems="center"
        flexWrap="nowrap"
        style={{ flex: "1 1 auto", minWidth: 0 }}
      >
        {children}
      </Flex>
      <Flex
        gap={4}
        alignItems="center"
        flexWrap="nowrap"
        style={{ flex: "0 0 auto" }}
      >
        <Tooltip text={info} placement="bottom-end">
          <Button aria-label="About this data">
            <Button.Prefix>
              <InformationIcon />
            </Button.Prefix>
          </Button>
        </Tooltip>
        <RangePicker range={range} onChange={onRangeChange} />
        <Button onClick={onRefresh} loading={loading}>
          <Button.Prefix>
            <RefreshIcon />
          </Button.Prefix>
          Refresh
        </Button>
      </Flex>
    </Flex>,
    filterSlot,
  );
};
