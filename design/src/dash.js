import liquidGL from "liquid-gl";
addEventListener("load",()=>{if(innerWidth<=620)return;try{liquidGL({target:"#voice",snapshot:"body",resolution:1.4,refraction:.03,bevelDepth:.14,bevelWidth:.2,frost:2,specular:true,shadow:true,on:{init(){window.lensReady=true}}})}catch(e){window.lensError=String(e)}});
