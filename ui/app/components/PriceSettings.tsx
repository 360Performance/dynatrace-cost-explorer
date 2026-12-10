import React, { useEffect, useState } from "react";
import { useCreateSettingsV2, useSettingsObjectsV2, useUpdateSettingsV2 } from "@dynatrace-sdk/react-hooks";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { FormField, Label, SecretInput, TextInput } from "@dynatrace/strato-components/forms";
import { Modal } from "@dynatrace/strato-components/overlays";
import { MessageContainer } from "@dynatrace/strato-components/content";
import type { Prices } from "./../prices";

const SCHEMA_ID = "rate-card-access";

interface Props {
  show: boolean;
  onDismiss: () => void;
  prices: Prices;
}

/** Where an admin enters the OAuth client the backend function uses to read the account's rate card. */
export const PriceSettings = ({ show, onDismiss, prices }: Props) => {
  const stored = useSettingsObjectsV2({ schemaId: SCHEMA_ID, addFields: "value" });
  const create = useCreateSettingsV2();
  const update = useUpdateSettingsV2();
  const existing = stored.data?.items[0];
  const current = existing?.value as { clientId?: string; accountUrn?: string } | undefined;

  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [urn, setUrn] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (show) {
      setClientId(current?.clientId ?? "");
      setUrn(current?.accountUrn ?? "");
      setSecret("");
      setError(undefined);
    }
  }, [show, current?.clientId, current?.accountUrn]);

  const valid = clientId.trim() !== "" && secret !== "" && /^urn:dtaccount:[0-9a-fA-F-]{36}$/.test(urn.trim());

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const value = { clientId: clientId.trim(), clientSecret: secret.trim(), accountUrn: urn.trim() };
      if (existing) {
        await update.execute({ objectId: existing.objectId, optimisticLockingVersion: existing.version, body: { value } });
      } else {
        await create.execute({ body: { schemaId: SCHEMA_ID, value } });
      }
      await stored.refetch();
      prices.refresh(); // fetch the rate card with the new credentials right away
      onDismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal show={show} onDismiss={onDismiss} title="Rate card access" size="medium"
      footer={
        <Flex justifyContent="flex-end" gap={8}>
          <Button onClick={onDismiss}>Cancel</Button>
          <Button variant="accent" onClick={() => void save()} disabled={!valid || saving}>Save and fetch prices</Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Paragraph>
          The app calculates costs from your account's rate card; until it is connected only usage is shown. Enter an OAuth client with the <b>account-uac-read</b> scope
          (permission account-viewer). The secret can only be read by the app's own backend function. Dynatrace also needs
          <b> sso.dynatrace.com</b> and <b>api.dynatrace.com</b> under Settings → General → External requests.
        </Paragraph>
        <Paragraph>
          Status: <b>{prices.label}</b>
        </Paragraph>
        {prices.problem && <MessageContainer variant="warning"><MessageContainer.Description>{prices.problem}</MessageContainer.Description></MessageContainer>}
        {error && <MessageContainer variant="critical"><MessageContainer.Description>{error}</MessageContainer.Description></MessageContainer>}
        <FormField>
          <Label>OAuth client ID</Label>
          <TextInput value={clientId} onChange={(v) => setClientId(v ?? "")} placeholder="dt0s02.XXXXXXXX" />
        </FormField>
        <FormField>
          <Label>OAuth client secret (re-enter on every save)</Label>
          <SecretInput value={secret} onChange={(v) => setSecret(v)} placeholder={existing ? "Re-enter the secret to save changes" : ""} />
        </FormField>
        <FormField>
          <Label>Account URN</Label>
          <TextInput value={urn} onChange={(v) => setUrn(v ?? "")} placeholder="urn:dtaccount:00000000-0000-0000-0000-000000000000" />
        </FormField>
      </Flex>
    </Modal>
  );
};
