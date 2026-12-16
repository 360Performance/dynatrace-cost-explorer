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

// Static styles hoisted to module scope (vercel rules/rendering-hoist-jsx): no per-render object churn.
// Relative sizing only (Thomas, 15.12.): tracks in %, spacing in em off the body font, no fixed px.
const GRID_STYLE: React.CSSProperties = { display: "grid", gridTemplateColumns: "fit-content(36%) 1fr auto", gap: "0.3em 0.7em", alignItems: "center" };
const LABEL_BASE: React.CSSProperties = {
  all: "unset",
  cursor: "pointer",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  padding: "0.15em 0.45em",
  borderRadius: Borders.Radius.Field.Default,
};
const LABEL_ON: React.CSSProperties = { ...LABEL_BASE, fontWeight: 600, color: Colors.Text.Primary.Default, background: Colors.Background.Field.Primary.Emphasized };
const LABEL_OFF: React.CSSProperties = { ...LABEL_BASE, fontWeight: 400, color: Colors.Text.Neutral.Default, background: "transparent" };
const BAR_BASE: React.CSSProperties = { height: "0.72em", borderRadius: "0 0.3em 0.3em 0" };
const VALUE_STYLE: React.CSSProperties = { fontVariantNumeric: "tabular-nums", color: Colors.Text.Neutral.Default };

/** Ranked horizontal bars; clicking a row toggles it as a filter. */
export const BarList = ({ items, selected, format, onToggle, colorOf, label }: Props) => {
  if (!items.length) return <Paragraph>No data for the current selection.</Paragraph>;
  const max = items[0][1];
  return (
    // fit-content(36%): label column hugs the longest label instead of reserving a flat 36% (huge dead gap between
    // short labels and bars); long labels still cap at 36% and ellipsize via the button's overflow:hidden.
    <div style={GRID_STYLE}>
      {items.map(([key, value]) => {
        const on = selected.has(key);
        return (
          <React.Fragment key={key}>
            <button
              type="button"
              title={key}
              aria-pressed={on}
              onClick={() => onToggle(key)}
              style={on ? LABEL_ON : LABEL_OFF}
            >
              {label ? label(key) : key}
            </button>
            <div style={{ opacity: selected.size && !on ? 0.4 : 1 }}>
              <div
                style={{
                  ...BAR_BASE,
                  width: `${Math.max(1, (value / max) * 100)}%`,
                  background: colorOf ? colorOf(key) : Colors.Charts.Categorical.Color01.Default,
                }}
              />
            </div>
            <span style={VALUE_STYLE}>{format(value)}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
};
