import { createContext, useContext } from "react";
import type { Prices } from "./prices";

interface AppContextValue {
  prices: Prices;
  /** open the rate card access dialog (the header cog) */
  openPrices: () => void;
}

export const AppContext = createContext<AppContextValue | undefined>(undefined);

export function useAppContext(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error("useAppContext must be used inside <AppContext.Provider>");
  return v;
}
