// The two sample pages. Served at /demo-site/1 and /demo-site/2, and read straight from here by the checker.

const page = (order: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sharma Sweets</title>
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fffaf2;color:#3b2412}
li{display:flex;justify-content:space-between;border-bottom:1px solid #ecd9bd;padding:8px 0}ul{padding:0}
label{display:block;margin:12px 0}input,select{display:block;width:100%;box-sizing:border-box;padding:10px;font:inherit}
button{padding:12px 20px;font:inherit;background:#a63a12;color:#fff;border:0;border-radius:6px}</style></head>
<body><h1>Sharma Sweets</h1><p>Fresh mithai, made every morning.</p>
<h2>Menu</h2><ul>
<li><span>Gulab Jamun (500 g)</span><b>₹220</b></li>
<li><span>Kaju Katli (500 g)</span><b>₹480</b></li>
<li><span>Rasgulla (500 g)</span><b>₹200</b></li>
<li><span>Motichoor Ladoo (500 g)</span><b>₹240</b></li></ul>
<h2>Order</h2>${order}</body></html>`;

const form = `<form method="post" action="/demo-site/2">
<label>Your name <input name="name" required></label>
<label>Phone <input name="phone" type="tel" required></label>
<label>Sweet <select name="item"><option>Gulab Jamun</option><option>Kaju Katli</option><option>Rasgulla</option><option>Motichoor Ladoo</option></select></label>
<label>Quantity (500 g boxes) <input name="quantity" type="number" min="1" value="1" required></label>
<button type="submit">Send order</button></form>`;

export const demoPages: Record<string, string> = {
  "/demo-site/1": page("<p>Online ordering coming soon.</p>"),
  "/demo-site/2": page(form),
};
export const demoOrderDone = page("<p><b>Thank you! Your order has been sent to Sharma Sweets.</b></p>");
