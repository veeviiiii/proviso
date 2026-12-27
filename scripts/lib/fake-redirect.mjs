// Test only: makes http://example.com answer with a redirect to http://192.168.1.1/
import http from "node:http";
import { syncBuiltinESMExports } from "node:module";
import { Readable } from "node:stream";
const get = http.get;
http.get = function (url, opts, cb) {
  if (url?.hostname !== "example.com") return get.apply(this, arguments);
  console.log("fake redirect sent");
  const res = Object.assign(Readable.from([]), { statusCode: 302, headers: { location: "http://192.168.1.1/" } });
  setImmediate(() => cb(res));
  return { on() {}, destroy() {} };
};
syncBuiltinESMExports();
