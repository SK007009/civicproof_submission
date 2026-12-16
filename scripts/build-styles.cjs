/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS build script */
const { readFileSync, readdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { compile } = require("tailwindcss");

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(file) : /\.[jt]sx?$/.test(file) ? [readFileSync(file, "utf8")] : [];
  });
}

async function main() {
  const css = readFileSync(require.resolve("tailwindcss/index.css"), "utf8");
  const compiler = await compile(css);
  const candidates = new Set(sources("src").join("\n").split(/[\s"'\`{}<>]+/));
  writeFileSync("src/app/tailwind.generated.css", compiler.build([...candidates]));
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
