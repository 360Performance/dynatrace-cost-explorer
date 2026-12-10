import React from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import { Paragraph, Strong } from "@dynatrace/strato-components/typography";
import { Modal } from "@dynatrace/strato-components/overlays";
import { Flex } from "@dynatrace/strato-components/layouts";
import type { Prices } from "./../prices";

interface Props {
  show: boolean;
  onDismiss: () => void;
  prices: Prices;
}

/** Short explanation of where the numbers come from, opened from the header help menu. */
export const AboutDialog = ({ show, onDismiss, prices }: Props) => (
  <Modal show={show} onDismiss={onDismiss} title="How Cost Explorer calculates costs" size="medium"
    footer={<Flex justifyContent="flex-end"><Button onClick={onDismiss}>Close</Button></Flex>}
  >
    <Flex flexDirection="column" gap={12}>
      <Paragraph>
        <Strong>Usage</Strong> comes from this tenant's billing usage events (<code>dt.system.events</code>), including the
        cost center and product they are allocated to.
      </Paragraph>
      <Paragraph>
        <Strong>Cost</Strong> is the usage multiplied by the price per unit of your account's rate card, read live through
        the OAuth client you enter in the settings. Without it the app shows usage only. The costs are calculated, not
        invoiced; the Account Management cost allocation has the authoritative figures. Status: {prices.label}.
      </Paragraph>
      <Paragraph>
        <Strong>Cost center and product</Strong> are two separate splits of the same usage. Log retention and metrics
        ingest are only reported per cost center or per product, so they drop out of the breakdowns when you filter by the
        other dimension.
      </Paragraph>
      <Paragraph>
        <Strong>Rate card access</Strong>: open the settings (cog) and enter an OAuth client of a service user with the
        account-uac-read scope and the account-viewer permission.
      </Paragraph>
    </Flex>
  </Modal>
);
