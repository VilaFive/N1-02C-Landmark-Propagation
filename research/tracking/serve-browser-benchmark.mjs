import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const allowedRoots = [
  resolve(repositoryRoot, "research", "tracking") + sep,
  resolve(repositoryRoot, "dist", "packages", "qc-core", "src") + sep,
];
const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
]);

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, {"Allow": "GET, HEAD"});
    response.end();
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
  } catch {
    response.writeHead(400);
    response.end();
    return;
  }
  const file = resolve(repositoryRoot, `.${pathname}`);
  const contentType = contentTypes.get(extname(file));
  if (!contentType || !allowedRoots.some(root => file.startsWith(root))) {
    response.writeHead(404);
    response.end();
    return;
  }
  try {
    const data = await readFile(file);
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": contentType,
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch (error) {
    if (error?.code !== "ENOENT" && error?.code !== "EISDIR") throw error;
    response.writeHead(404);
    response.end();
  }
});

server.listen(8765, "127.0.0.1", () => {
  console.log("Serving VF-046 synthetic browser benchmark on http://127.0.0.1:8765/research/tracking/browser-benchmark.html");
});
