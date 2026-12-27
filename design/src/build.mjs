import { buildSync } from "esbuild"; import { readFileSync as R, writeFileSync as W } from "node:fs";
const FONT='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Latin:wdth,wght@75..125,300..700&family=Rozha+One&display=swap">';
for (const [n,t] of [["landing","Proviso, rough landing page"],["dash","Proviso, rough dashboard"]]) {
  const js=buildSync({entryPoints:[n+".js"],bundle:true,minify:true,format:"iife",write:false,legalComments:"none"}).outputFiles[0].text.replace(/<\/script/g,"<\\/script");
  W(process.argv[2]+"/rough-"+(n==="dash"?"dashboard":n)+".html",`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title>${FONT}<style>${R("base.css","utf8")}${R(n+".css","utf8")}</style></head><body>${R(n+".body.html","utf8")}<script>${js}</script></body></html>`);
}
