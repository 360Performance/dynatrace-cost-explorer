import React from "react";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";
import { Paragraph } from "@dynatrace/strato-components/typography";

interface Props {
  items: [string, number][];
  selected: Set<string>;
  format: (v: number) => string;
  onToggle: (key: string) => void;
  colorOf?: (key: string) => string;
  label?: (key: string) => string;
}

/** Ranked horizontal bars; clicking a row toggles it as a filter. */
export const BarList = ({ items, selected, format, onToggle, colorOf, label }: Props) => {
  if (!items.length) return <Paragraph>No data for the current selection.</Paragraph>;
  const max = items[0][1];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(90px, 36%) 1fr auto", gap: "4px 10px", alignItems: "center" }}>
      {items.map(([key, value]) => {
        const on = selected.has(key);
        return (
          <React.Fragment key={key}>
            <button
              type="button"
              title={key}
              onClick={() => onToggle(key)}
              style={{
                all: "unset",
                cursor: "pointer",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                padding: "2px 6px",
                borderRadius: Borders.Radius.Field.Default,
                fontWeight: on ? 600 : 400,
                color: on ? Colors.Text.Primary.Default : Colors.Text.Neutral.Default,
                background: on ? Colors.Background.Field.Primary.Emphasized : "transparent",
              }}
            >
              {label ? label(key) : key}
            </button>
            <div style={{ opacity: selected.size && !on ? 0.4 : 1 }}>
              <div
                style={{
                  width: `${Math.max(1, (value / max) * 100)}%`,
                  height: 10,
                  borderRadius: "0 4px 4px 0",
                  background: colorOf ? colorOf(key) : Colors.Charts.Categorical.Color01.Default,
                }}
              />
            </div>
            <span style={{ fontVariantNumeric: "tabular-nums", color: Colors.Text.Neutral.Default }}>{format(value)}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
