// Create an embedded Worker from the exact standalone release.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync("index.html", "utf8").replace(
  '<html lang="en">',
  '<html lang="en" data-private-map>',
);
if (!html.includes("data-private-map>"))
  throw Error("Missing private site marker");
const handler = readFileSync("map-worker.js", "utf8");
const release = createHash("sha256")
  .update(handler)
  .update(html)
  .digest("hex")
  .slice(0, 20);
writeFileSync(
  process.argv[2],
  handler +
    "\nconst html=" +
    JSON.stringify(html) +
    ";\n" +
    `
export default {
 async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path==="/api/map")return mapRequest(request,env,"${release}")
 if(!["/","/index.html"].includes(path))return new Response("Not found",{status:404})
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}})
 }
}
`,
);
