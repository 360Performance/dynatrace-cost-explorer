import React, { type ReactNode } from "react";
import Colors from "@dynatrace/strato-design-tokens/colors";
import Borders from "@dynatrace/strato-design-tokens/borders";
import { Heading } from "@dynatrace/strato-components/typography";

interface Props {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: React.CSSProperties;
}

/** A bordered content card used for every chart and table. */
export const Panel = ({ title, actions, children, style }: Props) => (
  <section
    style={{
      background: Colors.Background.Surface.Default,
      border: `1px solid ${Colors.Border.Neutral.Default}`,
      borderRadius: Borders.Radius.Container.Default,
      padding: 16,
      minWidth: 0,
      ...style,
    }}
  >
    {(title || actions) && (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}>
        {title ? <Heading level={5}>{title}</Heading> : <span />}
        {actions}
      </div>
    )}
    {children}
  </section>
);
