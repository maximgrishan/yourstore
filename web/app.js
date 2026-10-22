const { createServer } = require("http");
const { parse } = require("url");
const path = require("path");
const next = require("next");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const app = next({ dev: false, dir: __dirname });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    handle(req, res, parse(req.url, true));
  });
  if (process.env.PORT) server.listen(process.env.PORT);
  else server.listen();
});
