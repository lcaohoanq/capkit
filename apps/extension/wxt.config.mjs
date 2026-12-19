import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  imports: false,
  manifest: {
    name: "CapKit",
    icons: {16:"/icons/capkit-16.png",48:"/icons/capkit-48.png",128:"/icons/capkit.png"},
    action: {default_icon:{16:"/icons/capkit-16.png",48:"/icons/capkit-48.png"}},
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
