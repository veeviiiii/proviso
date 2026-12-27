import { writeFileSync } from "node:fs";
const I={home:'<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',deal:'<path d="M7 4h10v16l-5-3-5 3z"/><path d="M10 9h4"/>',hist:'<path d="M4 12a8 8 0 1 0 3-6.2L4 8M4 4v4h4M12 8v5l3 2"/>',ppl:'<circle cx="9" cy="9" r="3.5"/><path d="M3 20c.5-4 3-5.500 6-5.500s5.500 1.500 6 5.500M16 6a3 3 0 0 1 0 6M18 15c2 .7 3 2.500 3 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',up:'<path d="M7 17L17 7M9 7h8v8"/>',down:'<path d="M17 7L7 17M15 17H7V9"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',back:'<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 5 5"/>'};
const i=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`, rs=n=>"₹"+n.toLocaleString("en-IN");
const out=[1200,0,2500,1800,0,3200,2000,2500], inn=[0,1500,0,3000,2200,0,6000,0], w=["9 Nov","16 Nov","23 Nov","30 Nov","7 Dec","14 Dec","21 Dec","28 Dec"], max=6400, sum=a=>a.reduce((x,y)=>x+y,0);
const pc=(x,y,s,z,bg,t,a,st,far="")=>`<a href="#" class="pc ${far}" style="--x:${x}px;--y:${y}px;--s:${s};z-index:${z};background:${bg}"><span class="t"><span>${t}</span></span><span><b class="num" style="font-size:24px">${a}</b><br><small>${st}</small></span></a>`;
const tx=(ic,t,s,a,st,c)=>`<div class="tx"><span class="ic">${i(ic)}</span><div><b style="font-weight:600">${t}</b><small>${s}</small></div><span class="a"><b class="num">${a}</b><br><span class="st ${c}">${st}</span></span></div>`;
const LOGO=process.argv[2];
writeFileSync("dash.body.html",`<div class="app"><aside class="glass"><span class="logo">${LOGO} Proviso</span><a class="n on" href="#">${i("home")}Overview</a><a class="n" href="#">${i("deal")}Deals</a><a class="n" href="#">${i("hist")}History</a><a class="n" href="#">${i("ppl")}People</a><a class="n" href="rough-landing.html">${i("back")}Landing page</a><div class="me"><b>Vedant</b><span>Stripe test mode</span></div></aside>
<div><header><div><h1>Good afternoon, Vedant</h1><span style="color:var(--muted)">1 deal needs you</span></div><a class="btn dark" href="#">${i("plus")}New deal</a></header>
<div class="stack" aria-label="Open deals">
${pc(-300,26,.86,1,"linear-gradient(140deg,#c9cfe2,#8f98b8)","Wooden lamp","₹6,000","Paid by Yash","far")}
${pc(-156,12,.93,2,"linear-gradient(140deg,#5b5670,#2b2838)","Shop logo","₹4,500","Held for Akshat")}
${pc(156,12,.93,2,"linear-gradient(140deg,#2f9d72,#10513a)","Poster","₹500","Paid to Akshat","r")}
${pc(300,26,.86,1,"linear-gradient(140deg,#d8d3ea,#a59cc6)","Menu page","₹2,000","Paid to Vee","far r")}
${pc(0,-4,1,3,"radial-gradient(120% 130% at 100% 0,#9c83ff,#5533d6 48%,#22155c)","Order form","₹3,000","Held for Vee. Needs you")}
</div>
<div class="glass panel"><div class="stats"><div><span>Held now</span><b class="num">${rs(7500)}</b></div><div><span>Paid out</span><b class="num">${rs(sum(out))}</b></div><div><span>Received</span><b class="num">${rs(sum(inn))}</b></div><div><span>Sent back to you</span><b class="num">${rs(400)}</b></div></div>
<div class="grid"><div style="display:grid;gap:14px"><div class="w"><div class="top"><h2>Money by week</h2><span class="legend"><span><i style="background:var(--key)"></i>Paid out</span><span><i style="background:#c3c1d1"></i>Received</span></span></div>
<div class="chart" role="img" aria-label="Paid out and received for 8 weeks">${w.map((d,k)=>`<div class="wk" title="Week of ${d}: paid out ${rs(out[k])}, received ${rs(inn[k])}">${k===6?"<em class=num>₹6,000</em>":""}<i style="height:${out[k]/max*100}%;background:var(--key)"></i><i style="height:${inn[k]/max*100}%;background:#c3c1d1"></i></div>`).join("")}</div><div class="x">${w.map(d=>`<span>${d}</span>`).join("")}</div></div></div>
<div style="display:grid;gap:14px"><div class="w now"><span class="st h">Your turn</span><h2 style="margin-top:8px">Is the order form done?</h2><p>The AI wasn’t sure. ₹3,000 is held for Vee until you decide.</p><div class="sent"><small>Vee sent</small>sharmasweets.example/order<small style="margin-top:8px">Not clear to the AI</small>The form opens, but no order went through.</div><a class="btn" href="#">Look and decide</a></div></div>
<div class="w" style="grid-column:1/-1"><div class="top"><h2>History</h2><a href="#" style="color:#5534e0;font-weight:600">See all</a></div>
${tx("up","Paid to Akshat","Poster · Today, 3:10 pm","₹500","Paid","p")}${tx("lock","Held for Akshat","Shop logo · Today, 11:20 am","₹4,500","Held","h")}${tx("up","Paid to Vee","Menu page · Yesterday, 20% late cut not used","₹2,000","Paid","p").replace(", 20% late cut not used","")}${tx("down","Received from Yash","Wooden lamp · 23 Dec","₹6,000","Received","p")}${tx("back","Back to you from Vee’s part","Late cut, 20% · 18 Dec","₹400","Returned","r")}
</div></div></div></div></div>
<div class="voice lens glass" id="voice"><span class="orb"></span><span><b>“Pay Akshat 500…”</b><small>Say “Hey Proviso”</small></span></div>
<div class="dock"><a class="on" href="#">${i("home")}</a><a href="#">${i("deal")}</a><span class="orb"></span><a href="#">${i("hist")}</a><a href="#">${i("ppl")}</a></div>
<div class="rough">Rough preview, example numbers · <a href="rough-landing.html">Landing page</a></div>`);
