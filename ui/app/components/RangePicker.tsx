import React, { useMemo } from "react";
import { TimeframeSelector } from "@dynatrace/strato-components/filters";
import { addDays, rangePresets, toDay } from "./../model";

export interface DayRange {
  /** first and last day, inclusive (UTC, yyyy-mm-dd) */
  from: string;
  to: string;
}

interface Props {
  range: DayRange;
  onChange: (range: DayRange) => void;
}

/** Date range picker for whole days: week, month, quarter and year presets instead of the sub-day ones. */
export const RangePicker = ({ range, onChange }: Props) => {
  const presets = useMemo(() => rangePresets(toDay(new Date())), []);
  // the picker works with an exclusive end: midnight after the last day
  const exclusive = (to: string): string => `${addDays(to, 1)}T00:00:00.000Z`;
  return (
    <TimeframeSelector
      value={{ from: `${range.from}T00:00:00.000Z`, to: exclusive(range.to) }}
      onChange={(v) => {
        if (v) onChange({ from: v.from.absoluteDate.slice(0, 10), to: toDay(new Date(Date.parse(v.to.absoluteDate) - 1)) });
      }}
    >
      <TimeframeSelector.Presets>
        {presets.map((p) => (
          <TimeframeSelector.PresetItem key={p.label} value={{ from: `${p.from}T00:00:00.000Z`, to: exclusive(p.to) }}>
            {p.label}
          </TimeframeSelector.PresetItem>
        ))}
      </TimeframeSelector.Presets>
    </TimeframeSelector>
  );
};
