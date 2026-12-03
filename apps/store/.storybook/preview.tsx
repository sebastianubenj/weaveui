import "../src/index.css";
import "./preview.css";
import type { Decorator, Preview } from "@storybook/react-vite";
import { MINIMAL_VIEWPORTS } from "storybook/viewport";
import { sb } from "storybook/test";
import { badgeContrastConfig } from "../../../packages/ds/.storybook/badge-contrast";

sb.mock(import("../src/lib/supabase.ts"));
sb.mock(import("../src/lib/password-security.ts"));
sb.mock(import("../src/lib/account-data.ts"));

const withTheme: Decorator = (Story, context) => {
  const theme = context.globals.theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.weaveuiTheme = theme;
  return <Story />;
};

const preview: Preview = {
  beforeEach: () => {
    sessionStorage.removeItem("weave-guest-addresses");
    sessionStorage.removeItem("weave-guest-demo-cards");
  },
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Color theme",
      toolbar: {
        title: "Theme",
        icon: "circlehollow",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
  parameters: {
    viewport: {
      options: MINIMAL_VIEWPORTS,
    },
    backgrounds: {
      disabled: true,
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      config: badgeContrastConfig,
      test: "error",
    },
  },
};

export default preview;
