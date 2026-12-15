import React from "react";
import { Link, useLocation } from "react-router-dom";
import { AppHeader } from "@dynatrace/strato-components/layouts";
import { HelpMenu } from "@dynatrace/strato-components/layouts";
import { SettingIcon } from "@dynatrace/strato-icons";

interface Props {
  onOpenPrices: () => void;
  onOpenHelp: () => void;
  /** the rate card is not connected yet: the cog tooltip asks for the setup */
  needsSetup: boolean;
}

export const Header = ({ onOpenPrices, onOpenHelp, needsSetup }: Props) => {
  const onQueries = useLocation().pathname.startsWith("/queries");
  return (
    <AppHeader>
      <AppHeader.Navigation>
        <AppHeader.Logo as={Link} to="/" />
        <AppHeader.NavigationItem as={Link} to="/" isSelected={!onQueries}>
          Overview
        </AppHeader.NavigationItem>
        <AppHeader.NavigationItem as={Link} to="/queries" isSelected={onQueries}>
          Query Usage
        </AppHeader.NavigationItem>
      </AppHeader.Navigation>
      <AppHeader.ActionItems>
        <AppHeader.ActionButton
          prefixIcon={<SettingIcon />}
          onClick={onOpenPrices}
          isSelected={needsSetup}
          aria-label="Settings: rate card access"
          title={needsSetup ? "Rate card not connected. Set it up to see costs." : "Settings: rate card access"}
        />
      </AppHeader.ActionItems>
      {/* AppHeader draws navigation, then action items, then menus: a HelpMenu placed here ends up right of the cog.
          Inside ActionItems it would be drawn before the action buttons. */}
      <HelpMenu entries={{ documentation: [{ label: "How costs are calculated", onSelect: onOpenHelp }], about: "default" }} />
    </AppHeader>
  );
};
