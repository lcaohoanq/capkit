import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  imports: false,
  manifest: {
    name: "CapKit",
    minimum_chrome_version: "116",
    description:
      "Capture screenshots and record tabs, windows, screens or camera locally.",
    permissions: ["activeTab", "scripting"],
    commands: {
      visible: {
        suggested_key: {
          default: "Alt+Shift+V",
        },
        description: "Capture visible area",
      },
      full: {
        suggested_key: {
          default: "Alt+Shift+F",
        },
        description: "Capture full page",
      },
      region: {
        suggested_key: {
          default: "Alt+Shift+S",
        },
        description: "Select a region",
      },
    },
  },
});
