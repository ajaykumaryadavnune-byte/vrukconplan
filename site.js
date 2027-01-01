const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
/* language, remembered between pages */
let lang="en";try{lang=localStorage.getItem("vc-lang")||"en"}catch{}
function setLang(l){lang=l;document.documentElement.lang=l;$$("[data-en]").forEach(x=>x.textContent=x.dataset[l]);const b=$("#lang");b.textContent=l==="en"?"తెలుగు":"English";b.lang=l==="en"?"te":"en";try{localStorage.setItem("vc-lang",l)}catch{}}
if(lang==="te")setLang("te");$("#lang").onclick=()=>setLang(lang==="en"?"te":"en");
const nav=$("nav"),menu=$("#menu");menu.onclick=()=>menu.setAttribute("aria-expanded",nav.classList.toggle("open"));nav.onclick=e=>{if(e.target.closest("a")){nav.classList.remove("open");menu.setAttribute("aria-expanded",false)}};
/* picture viewer */
const dlg=$("dialog");if(dlg){$$(".gal button").forEach(b=>b.onclick=()=>{const i=$("img",b);$("img",dlg).src=i.src;$("img",dlg).alt=i.alt;$(".bar span",dlg).textContent=$("span",b).textContent;dlg.showModal()});dlg.onclick=e=>{if(e.target===dlg||e.target.closest("button"))dlg.close()}}
$$(".filter button").forEach(b=>b.onclick=()=>{$$(".filter button").forEach(x=>x.setAttribute("aria-pressed",x===b));$$(".gal button").forEach(x=>x.hidden=b.dataset.f!=="all"&&x.dataset.k!==b.dataset.f);$$(".gal button").forEach(x=>x.style.display=x.hidden?"none":"")});
/* service or district chosen on the services page goes into the form */
$$("[data-pick]").forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.pick.split("|");$("#f-"+k).value=v;$$(`[data-pick^="${k}|"]`).forEach(x=>x.setAttribute("aria-pressed",x===b));$(k==="service"?"#districts":"#contact").scrollIntoView();if(k==="district")$("#f-name").focus({preventScroll:true})});
/* enquiry form: saves to the VrukshaConplan enquiry register (Google Sheet) */
const form=$("#enquiry");if(form){const say=(en,te)=>$(".msg",form).textContent=lang==="te"?te:en;
form.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form));if(d.website)return;d.location=[d.location.trim(),d.district].filter(Boolean).join(", ");
if(d.phone.replace(/\D/g,"").length<10){say("Please enter a 10 digit mobile number.","దయచేసి 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి.");form.phone.focus();return}
const b=$("button[type=submit]",form);b.disabled=true;say("Sending...","పంపుతున్నాము...");
fetch("/api/portal",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"web",n:d.name,ph:d.phone,svc:d.service,pl:d.location,note:d.message})}).catch(()=>{});
try{await fetch("https://script.google.com/macros/s/AKfycbwxWZ6Ds0QS7bNAq1GodR03_fPeUGn-waC0uqIMra-C17Pb2R3DJ4A819Gk5YlfKS-sdg/exec",{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({name:d.name,phone:d.phone,email:"",service:d.service,location:d.location,message:d.message})});location.href="thank-you.html"}
catch{b.disabled=false;say("Could not send. Please call or WhatsApp us.","పంపలేకపోయాము. దయచేసి కాల్ లేదా వాట్సాప్ చేయండి.")}};
$("#byWa").onclick=()=>{const d=Object.fromEntries(new FormData(form));d.location=[d.location.trim(),d.district].filter(Boolean).join(", ");const a=document.createElement("a");a.target="_blank";a.rel="noopener";a.href="https://wa.me/917799299297?text="+encodeURIComponent(`Hello VrukshaConplan\nName: ${d.name}\nMobile: ${d.phone}\nService: ${d.service}\nPlace: ${d.location}\nDetails: ${d.message}`);a.click()}}
$("#year").textContent=new Date().getFullYear();
