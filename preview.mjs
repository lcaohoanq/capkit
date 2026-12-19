import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync("apps/playground/dist/" + file, "utf8");
const page = read("index.html");
const script = read(page.match(/src="\/([^"]+\.js)"/)[1]);
const css = read(page.match(/href="\/([^"]+\.css)"/)[1]);
writeFileSync(
  "CapKit.html",
  page
    .replace(/<script[^>]*><\/script>/, "")
    .replace(/<link[^>]*>/, () => "<style>" + css + "</style>")
    .replace(
      "</body>",
      () =>
        '<script type="module">' +
        script.replaceAll("</script", "<\\/script") +
        "</script></body>",
    ),
);
