import { readFileSync, writeFileSync } from "node:fs";
for (const [app, output] of [
  ["playground", "CapKit.html"],
  ["editor", "CapKit-Editor.html"],
]) {
  const read = (file) => readFileSync("apps/" + app + "/dist/" + file, "utf8");
  const page = read("index.html");
  const script = read(page.match(/src="\/([^"]+\.js)"/)[1]);
  const css = read(page.match(/href="\/([^"]+\.css)"/)[1]);
  writeFileSync(
    output,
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
}
