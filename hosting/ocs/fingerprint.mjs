import { createHash } from "node:crypto";
import { join } from "node:path";

// keep the original urls for old pages and social previews. only reference
// byte-identical, content-addressed copies from the new page.
export async function fingerprint(root) {
  const versions = new Map();
  const file = path => Bun.file(join(root, path));
  async function publish(path, content) {
    const hash = createHash("sha256").update(content).digest("hex").slice(0, 24);
    const name = path.replace(/(\.\w+)$/, "." + hash + "$1");
    await Bun.write(file(name), content);
    versions.set(path, "/" + name);
  }
  function url(path) {
    const versioned = versions.get(path);
    if (!versioned) throw new Error("unstaged hub asset " + path);
    return versioned;
  }

  // hash dependencies first, so an import or artwork change also invalidates
  // its parent module or stylesheet and ultimately the html validator.
  const leaves = [...new Bun.Glob("**/*.{svg,webp,woff2,vtt,js}").scanSync(root)];
  for (const path of leaves) {
    if (path !== "app.js") await publish(path, await file(path).bytes());
  }
  const script = await file("app.js").text();
  await publish("app.js", script.replace(/"\.\/([^"]+\.js)"/g, (_, path) => '"' + url(path) + '"'));
  const styles = await file("styles.css").text();
  await publish("styles.css", styles.replace(/url\(\/([^)]+)\)/g, (_, path) => "url(" + url(path) + ")"));

  const page = file("index.html");
  const html = new HTMLRewriter().on("link[href], script[src], img[src], track[src]", {
    element(el) {
      const attr = el.tagName === "link" ? "href" : "src";
      const path = el.getAttribute(attr);
      if (path.startsWith("/")) el.setAttribute(attr, url(path.slice(1)));
    },
  }).transform(new Response(await page.text()));
  await Bun.write(page, await html.text());
}
