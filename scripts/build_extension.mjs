import {copyFile,mkdir} from "node:fs/promises";
await mkdir("dist/extension",{recursive:true});
await copyFile("extension/manifest.json","dist/manifest.json");
await copyFile("extension/demo.html","dist/extension/demo.html");
await copyFile("extension/permissions.html","dist/extension/permissions.html");
await copyFile("extension/bootstrap.js","dist/extension/bootstrap.js");
