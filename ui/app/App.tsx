import Colors from "@dynatrace/strato-design-tokens/colors";
import { PageLayout, Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { ProgressCircle } from "@dynatrace/strato-components/content";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { Costs } from "./pages/Costs";
import { Usage } from "./pages/Usage";
import { QueryUsage } from "./pages/QueryUsage";
import { Header } from "./components/Header";
import { PriceSettings } from "./components/PriceSettings";
import { AboutDialog } from "./components/AboutDialog";
import { AppContext } from "./AppContext";
import { usePrices } from "./prices";

export const App = () => {
  const prices = usePrices();
  const [showPrices, setShowPrices] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  // first launch without a rate card: ask for the OAuth client right away (it can be dismissed; usage stays available)
  const asked = useRef(false);
  useEffect(() => {
    if (!prices.loading && !prices.live && !prices.configured && !asked.current) {
      asked.current = true;
      setShowPrices(true);
    }
  }, [prices.loading, prices.live, prices.configured]);
  const [filterSlot, setFilterSlot] = useState<HTMLElement | null>(null);
  const ctx = useMemo(() => ({ prices, openPrices: () => setShowPrices(true), filterSlot }), [prices, filterSlot]);

  return (
    <AppContext.Provider value={ctx}>
      <PageLayout>
        <PageLayout.Header>
          <Header onOpenPrices={() => setShowPrices(true)} onOpenHelp={() => setShowHelp(true)} needsSetup={!prices.live} />
          {/* inset divider between the app header and the filter row, like the native apps */}
          <div style={{ margin: "8px 0 0", borderTop: `1px solid ${Colors.Border.Neutral.Subdued}` }} />
          {/* pages render their filter row here (FilterRow), so it is part of the header and never scrolls; the negative
              margins cancel the header padding so the row spans the full width */}
          <div ref={setFilterSlot} style={{ margin: "0 -8px -8px" }} />
        </PageLayout.Header>
        <PageLayout.Content style={{ padding: 0 }}>
          {prices.loading ? (
            <Flex alignItems="center" gap={8} padding={16}>
              <ProgressCircle /> <Paragraph>Loading prices…</Paragraph>
            </Flex>
          ) : (
            <Routes>
              <Route path="/queries" element={<QueryUsage />} />
              <Route path="*" element={prices.live ? <Costs /> : <Usage />} />
            </Routes>
          )}
        </PageLayout.Content>
      </PageLayout>
      <PriceSettings show={showPrices} onDismiss={() => setShowPrices(false)} prices={prices} />
      <AboutDialog show={showHelp} onDismiss={() => setShowHelp(false)} prices={prices} />
    </AppContext.Provider>
  );
};
