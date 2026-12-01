// Local-only static server for the mock preview (127.0.0.1, serves repo root read-only).
import {createServer} from "node:http";import {readFile} from "node:fs/promises";import {extname,resolve,sep} from "node:path";
const root=resolve(import.meta.dirname,"../..");const types={".html":"text/html",".mjs":"text/javascript",".js":"text/javascript"};
export function serve(port=0){return new Promise(ok=>{const s=createServer(async(req,res)=>{
 try{const p=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://x").pathname));
  if(!p.startsWith(root+sep)||!(p.includes(sep+"dist"+sep)||p.includes(sep+"research"+sep+"lead-ui"+sep)))throw 0;
  const b=await readFile(p);res.writeHead(200,{"content-type":types[extname(p)]||"application/octet-stream"});res.end(b);}
 catch{res.writeHead(404);res.end();}}).listen(port,"127.0.0.1",()=>ok(s));});}
if(process.argv[1]===import.meta.filename){const s=await serve(8765);console.log("http://127.0.0.1:8765/research/lead-ui/preview.html");}
