import React from "react";

const css = `
.left-legend [data-testid="chart-legend-item"],
.left-legend [data-testid="chart-legend-item"] button,
.left-legend [data-testid="chart-legend-name-wrapper"] {
  justify-content: flex-start;
  text-align: left;
}
.left-legend [data-testid="chart-legend-item"] .button-children {
  text-align: left;
}
`;

/** Strato centers the legend labels and has no prop for it; this wrapper left-aligns them next to their color dots. */
export const LeftAlignedLegend = ({ children }: { children: React.ReactNode }) => (
  <div className="left-legend">
    <style>{css}</style>
    {children}
  </div>
);
