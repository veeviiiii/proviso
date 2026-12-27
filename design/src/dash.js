import liquidGL from "liquid-gl";
window.addEventListener("load",()=>{const v=document.getElementById("voice");v.classList.remove("glass");try{liquidGL({target:"#voice",snapshot:"body",resolution:1.4,refraction:.03,bevelDepth:.12,bevelWidth:.3,frost:0,specular:false,shadow:true,on:{init(){window.lensReady=true}}})}catch(e){window.lensError=String(e);v.classList.add("glass")}});
