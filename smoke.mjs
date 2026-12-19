import { build } from "vite";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import assert from "node:assert/strict";
const result = await build({
  configFile: false,
  build: { ssr: "apps/playground/main.tsx", write: false },
  logLevel: "error",
});
// Resolve package imports from the workspace during server rendering.
const code = result.output[0].code.replace(
  /from "([^"]+)"/g,
  (_, name) => 'from "' + import.meta.resolve(name) + '"',
);
const { Preview, pages } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
for (const light of [true, false])
  for (const page of pages.keys()) {
    const html = renderToStaticMarkup(
      createElement(Preview, { page, light, go() {} }),
    );
    assert.ok(html.includes("<article") && html.length > 250, pages[page]);
  }
console.log("Rendered all " + pages.length + " screens in both themes");
