import React from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import { Paragraph, Strong } from "@dynatrace/strato-components/typography";
import { MessageContainer } from "@dynatrace/strato-components/content";
import type { Prices } from "./../prices";

interface Props {
  prices: Prices;
  onSetup: () => void;
}

/** Shown while the rate card is not available: explains what to create and enter so that costs can be shown. */
export const SetupBanner = ({ prices, onSetup }: Props) => {
  const failed = !!prices.problem && prices.configured;
  return (
    <MessageContainer variant={failed ? "critical" : "warning"}>
      <MessageContainer.Title>
        {failed ? "The rate card could not be read, so only usage is shown" : "Costs are not shown yet: the rate card is not connected, so only usage is shown"}
      </MessageContainer.Title>
      <MessageContainer.Description>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {failed && <Paragraph><Strong>Reason:</Strong> {prices.problem}</Paragraph>}
        <Paragraph>To see costs, create an OAuth client in Account Management (Identity &amp; access management → OAuth clients) and enter it in the app settings (cog):</Paragraph>
        <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
          <li>Use a <Strong>service user</Strong> with the <Strong>account-viewer</Strong> permission, granted at account level.</li>
          <li>Give the client the scope <Strong>account-uac-read</Strong>.</li>
          <li>Enter the client ID, the client secret and your account URN (<code>urn:dtaccount:&lt;account-uuid&gt;</code>).</li>
          <li>Allow <Strong>sso.dynatrace.com</Strong> and <Strong>api.dynatrace.com</Strong> under Settings → General → External requests.</li>
        </ul>
        </div>
      </MessageContainer.Description>
      <MessageContainer.Actions>
        <Button variant="accent" onClick={onSetup}>{failed ? "Check settings" : "Set up now"}</Button>
      </MessageContainer.Actions>
    </MessageContainer>
  );
};
