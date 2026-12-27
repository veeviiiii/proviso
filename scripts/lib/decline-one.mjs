// Test only: makes the card fail for the Rs 3,000 hold, so we can see the Rs 2,000 hold being cancelled at real Stripe.
import http from "node:http";
const write = http.ClientRequest.prototype.write;
http.ClientRequest.prototype.write = function (chunk, ...rest) {
  if (this.host === "api.stripe.com" && String(chunk).includes("amount=300000")) {
    chunk = String(chunk).replace(/payment_method=pm_\w+/, "payment_method=pm_card_chargeDeclined");
    if (!this.headersSent) this.setHeader("Content-Length", Buffer.byteLength(chunk));
  }
  return write.call(this, chunk, ...rest);
};
