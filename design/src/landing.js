import * as T from "three";
import liquidGL from "liquid-gl";
const $=(q,e=document)=>e.querySelector(q), $$=(q,e=document)=>[...e.querySelectorAll(q)], still=matchMedia("(prefers-reduced-motion: reduce)").matches;
// ridged edge of the held coin: lit ridges are the days left
$("#ticks").innerHTML=Array.from({length:42},(_,i)=>{const a=(i/42)*Math.PI*2-Math.PI/2,c=Math.cos(a),s=Math.sin(a);return `<path d="M${75+c*60} ${75+s*60}L${75+c*69} ${75+s*69}" stroke="${i<30?"#8f74ff":"#3a3942"}"/>`}).join("");
// where the money is: ten coins of 500
const till=$("#till"), coins=Array.from({length:10},()=>{const d=document.createElement("div");d.className="c";d.innerHTML='<i class="edge"></i>';till.append(d);return d});
const says=["Stripe holds it on the payer’s card. Nobody can spend it, and nobody has been paid.","The work passed the check, so all of it is paid.","This deal takes 20% off for being late. That part goes straight back to the payer.","The deadline passed with nothing sent. The hold ends and the payer keeps all of it."], split=[[0,10,0],[0,0,10],[2,0,8],[10,0,0]];
function outcome(o){let n=0;split[o].forEach((k,col)=>{const box=till.children[col];box.classList.toggle("on",k>0);$(".amt",box).textContent="₹"+(k*500).toLocaleString("en-IN");for(let j=0;j<k;j++,n++){const c=coins[n];c.className="c "+["b","","p"][col];c.style.transitionDelay=j*28+"ms";c.style.transform=`translate(${col*100}%,${-j*17-2}px)`}});$("#note").textContent=says[o];$$(".pick button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.o==o))}
$$(".pick button").forEach(b=>b.onclick=()=>outcome(+b.dataset.o));outcome(0);

async function mint(){
await Promise.all([document.fonts.load('200px "Rozha One"',"₹"),document.fonts.load('600 60px "Anek Latin"')]).catch(()=>{});
const box=$("#coin"), r=new T.WebGLRenderer({antialias:true,alpha:true});r.setPixelRatio(Math.min(devicePixelRatio,1.5));r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;box.append(r.domElement);
const s=new T.Scene(),cam=new T.PerspectiveCamera(26,1,.1,40);
// a dark studio: one big soft light, one thin violet strip, one low fill
const room=new T.Scene();room.background=new T.Color("#050507");const lamp=(w,h,c,k,p)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);room.add(m);return m};
lamp(5,3,"#ffffff",9,[-5,5,4]);lamp(.7,8,"#8a68ff",16,[6,0,2.5]);lamp(7,.6,"#ffffff",5,[1,-5,4]);lamp(2,2,"#d9d2ff",3,[2,3,7]);
const pm=new T.PMREMGenerator(r);s.environment=pm.fromScene(room,.02).texture;
const N=1024,mid=N/2;
function strike(words,middle,tone){const c=document.createElement("canvas");c.width=c.height=N;const g=c.getContext("2d",{willReadFrequently:true});g.fillStyle="#000";g.fillRect(0,0,N,N);g.translate(mid,mid);
 // engraved rosette, like on a banknote
 g.lineWidth=2.2;for(let k=0;k<14;k++){g.strokeStyle="#4a4a4a";g.beginPath();for(let a=0;a<=720;a++){const t=a/720*Math.PI*2,R=316+34*Math.sin(t*18+k*Math.PI/7)*Math.cos(t*3);g.lineTo(Math.cos(t)*R,Math.sin(t)*R)}g.stroke()}
 g.lineWidth=5;g.strokeStyle="#9a9a9a";for(const R of [366,272]){g.beginPath();g.arc(0,0,R,0,7);g.stroke()}
 g.fillStyle="#fff";g.font='600 62px "Anek Latin"';g.fontStretch="expanded";g.textAlign="center";g.textBaseline="middle";const total=[...words].reduce((x,ch)=>x+g.measureText(ch).width+7,0),scale=Math.PI*2/total;let a=-total*scale/2;for(const ch of words){const w=(g.measureText(ch).width+7)*scale;g.save();g.rotate(a+w/2);g.fillText(ch,0,-436);g.restore();a+=w}
 middle(g);
 const soft=document.createElement("canvas");soft.width=soft.height=N;const q=soft.getContext("2d",{willReadFrequently:true});q.filter="blur(2px)";q.drawImage(c,0,0);const h=q.getImageData(0,0,N,N).data,nor=q.createImageData(N,N),col=q.createImageData(N,N),H=(x,y)=>h[((Math.min(N-1,Math.max(0,y))*N)+Math.min(N-1,Math.max(0,x)))*4]/255;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4,dx=(H(x-1,y)-H(x+1,y))*3.4,dy=(H(x,y+1)-H(x,y-1))*3.4,l=Math.hypot(dx,dy,1),v=H(x,y);nor.data[i]=(dx/l*.5+.5)*255;nor.data[i+1]=(dy/l*.5+.5)*255;nor.data[i+2]=(1/l*.5+.5)*255;nor.data[i+3]=255;for(let k=0;k<3;k++)col.data[i+k]=[52,50,62][k]*(1-v)+tone[k]*v;col.data[i+3]=255}
 const tex=(d,srgb)=>{const e=document.createElement("canvas");e.width=e.height=N;e.getContext("2d").putImageData(d,0,0);const t=new T.CanvasTexture(e);if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
 return new T.MeshStandardMaterial({map:tex(col,true),normalMap:tex(nor),metalness:.92,roughness:.36,emissive:new T.Color(`rgb(${tone})`),emissiveMap:tex(col,true),emissiveIntensity:.42})}
const held=strike("HELD UNTIL THE WORK IS DONE  •  PROVISO  •  ",g=>{g.font='400 520px "Rozha One"';g.fillText("₹",0,34)},[168,150,246]);
const paid=strike("PAID BECAUSE THE WORK WAS DONE  •  PROVISO  •  ",g=>{g.lineWidth=66;g.strokeStyle="#fff";g.lineCap="butt";g.lineJoin="miter";g.beginPath();g.moveTo(-138,2);g.lineTo(-38,104);g.lineTo(146,-112);g.stroke()},[104,226,168]);
const metal=new T.MeshStandardMaterial({color:"#3b3a43",metalness:1,roughness:.26}), coin=new T.Group(), body=new T.Group();body.rotation.x=Math.PI/2;
const lip=[[.9,.062],[.908,.098],[.925,.112],[.972,.112],[.998,.09]],lathe=k=>{const m=new T.Mesh(new T.LatheGeometry(lip.map(([x,y])=>new T.Vector2(x,y*k)),160),metal);m.material=metal;return m};metal.side=T.DoubleSide;body.add(lathe(1),lathe(-1));
const side=new T.CylinderGeometry(1,1,.18,960,1,true),p=side.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),t=Math.atan2(z,x),k=1-.014*(.5+.5*Math.cos(t*160));p.setX(i,x*k);p.setZ(i,z*k)}side.computeVertexNormals();body.add(new T.Mesh(side,metal));coin.add(body);
const disc=new T.CircleGeometry(.905,128),a=new T.Mesh(disc,held),b=new T.Mesh(disc,paid);a.position.z=.062;b.position.z=-.062;b.rotation.y=Math.PI;coin.add(a,b);s.add(coin);
const sun=new T.DirectionalLight("#fff",2.2);sun.position.set(-3,4,3);s.add(sun);
let side01=0,turn=0,px=0,py=0,tx=0,ty=0,seen=true,touched=false;
const show=k=>{side01=k;$$(".sides button").forEach(e=>e.setAttribute("aria-pressed",e.dataset.side==k))};$$(".sides button").forEach(e=>e.onclick=()=>{touched=true;show(+e.dataset.side)});box.onclick=()=>{touched=true;show(1-side01)};
addEventListener("pointermove",e=>{tx=(e.clientX/innerWidth-.5);ty=(e.clientY/innerHeight-.5)},{passive:true});
const fit=()=>{const w=box.clientWidth,h=box.clientHeight;r.setSize(w,h,false);cam.aspect=w/h;const need=w/h>1?2.62:2.5/(w/h);cam.position.z=need/2/Math.tan(13*Math.PI/180);cam.updateProjectionMatrix()};fit();new ResizeObserver(fit).observe(box);new IntersectionObserver(e=>seen=e[0].isIntersecting).observe(box);
let was=0;const draw=ms=>{const dt=Math.min(.05,(ms-was)/1000);was=ms;const f=1-Math.exp(-dt*3.6);turn+=(side01*Math.PI-turn)*(still?1:f);px+=(tx-px)*f;py+=(ty-py)*f;coin.rotation.set(.2+py*.35+Math.sin(ms/2600)*.03,-.5+turn+px*.5+Math.sin(ms/3100)*.06,-.12);r.render(s,cam)};
if(still){draw(0);$$(".sides button").forEach(e=>e.addEventListener("click",()=>draw(0)))}else{r.setAnimationLoop(ms=>seen&&draw(ms));setTimeout(()=>touched||(show(1),setTimeout(()=>touched||show(0),3200)),4200)}
window.coinReady=true}
mint();
addEventListener("load",()=>{try{liquidGL({target:"#nav",snapshot:"body",resolution:1.2,refraction:.03,bevelDepth:.12,bevelWidth:.12,frost:2,specular:true,shadow:false,on:{init(){window.lensReady=true}}})}catch(e){window.lensError=String(e)}});
