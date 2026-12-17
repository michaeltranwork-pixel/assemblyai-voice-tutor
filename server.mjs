import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import sirv from "sirv";
import { createHandler } from "./voice-api.mjs";

export function createApp(key, request) {
  // API-only tests and the live check do not require a front-end build.
  let assets;
  function serveAssets(req, res) {
    assets ??= sirv(fileURLToPath(new URL("./dist", import.meta.url)));
    return assets(req, res);
  }
  return createServer(createHandler({ key, request, serveAssets }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, "127.0.0.1", () =>
    console.log(`Parla → http://localhost:${port}`),
  );
}
