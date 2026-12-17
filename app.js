"use strict";
const $=id=>document.getElementById(id);
const needLock=op=>["Reprise","Expulsion","Constat"].includes(op);
const dateNow=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const group=(items,key)=>{const m=new Map();for(const item of items){const k=item[key];if(!m.has(k))m.set(k,[]);m.get(k).push(item)}return m};
const line=r=>r.op==="Saisie"?r.count+(r.count===1?" saisie":" saisies"):r.op+" · "+r.ref+(r.detail?" · "+(r.locks>1?r.locks+" × ":"")+r.detail:"");
const frDate=d=>new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z"));
function report(items){
let html="",plain="";
for(const [date,rows] of group([...items].sort((a,b)=>a.date.localeCompare(b.date)),"date")){
 html+='<p style="color:#e54476;font-weight:bold;line-height:1.2">━━━━━━━━━━━━━━━━━━━━<br>━━━━━━━━━━━━━━━━━━━━</p>';
 plain+="━━━━━━━━━━━━━━━━━━━━\n━━━━━━━━━━━━━━━━━━━━\n";
 for(const [study,entries] of group(rows,"study")){
 html+='<h2 style="margin:10px 0 8px;font-size:21px"><strong><u>'+safe(study+" · "+frDate(date))+'</u></strong></h2>';
 plain+=study+" · "+frDate(date)+"\n";
 for(const [client,rs] of group(entries,"client")){
 const count=rs.reduce((n,r)=>n+r.count,0), locks=rs.reduce((n,r)=>n+r.locks,0);
 const opName=rs.every(r=>r.op==="Saisie")?(count===1?"saisie":"saisies"):rs.every(r=>r.op==="Constat")?(count===1?"constat":"constats"):(count===1?"opération":"opérations");
 const title=client+" · "+count+" "+opName+(locks?" · "+locks+(locks===1?" changement de serrure":" changements de serrure"):"");
 html+='<h3 style="font-size:17px"><mark style="background-color:#482d1c;color:#ffab65"><strong><u>'+safe(title)+'</u></strong></mark></h3><ul>';
 plain+="\n"+title+"\n";
 for(const r of rs){html+="<li>"+safe(line(r))+"</li>";plain+="• "+line(r)+"\n"}
 html+="</ul>";
 }
 }
 plain+="\n";
}
return {html,plain};
}
if(typeof module!=="undefined") module.exports={needLock,line,report};
if(typeof document!=="undefined"){
let rows=[], edit=null, locker=null;
const storage="carnet-interventions-atlas-v1";
try{rows=JSON.parse(localStorage.getItem(storage)||"[]");if(!Array.isArray(rows))rows=[]}catch{}
const status=t=>{$("status").textContent=t};
function save(next){try{localStorage.setItem(storage,JSON.stringify(next));rows=next;render();return true}catch{status("Enregistrement impossible sur ce navigateur. Aucune saisie ajoutée.");return false}}
function current(){return rows.filter(r=>$("all").checked||r.date===$("day").value)}
function options(){const update=(id,ls)=>{$(id).replaceChildren(...[...new Set(ls)].map(v=>{const o=document.createElement("option");o.value=v;return o}))};
update("studies",rows.map(r=>r.study));update("clients",rows.filter(r=>!$("study").value.trim()||r.study===$("study").value.trim()).map(r=>r.client))}
function render(){
 const list=current();$("badge").textContent=String(rows.filter(r=>r.date===dateNow()).length);
 $("preview").innerHTML=report(list).html||"<p>Aucune intervention pour cette date.</p>";
 $("copy").disabled=$("notes").disabled=!list.length;options();
 $("records").replaceChildren(...list.map(r=>{const li=document.createElement("li");li.textContent=r.study+" · "+r.client+" · "+line(r)+" ";
 const a=document.createElement("button");a.textContent="Modifier";a.onclick=()=>load(r);
 const b=document.createElement("button");b.textContent="Supprimer";b.onclick=()=>{if(confirm("Supprimer cette intervention ?")){if(save(rows.filter(x=>x.id!==r.id)))status("Intervention supprimée.")}};li.append(a,b);return li}));
}
function view(recap){$("recap").hidden=!recap;$("saisie").hidden=recap;$("saisieTab").setAttribute("aria-pressed",String(!recap));$("recapTab").setAttribute("aria-pressed",String(recap));if(recap)render()}
function sync(){
 const op=$("op").value, isS=op==="Saisie", ask=needLock(op), spec=ask&&locker===true;
 $("ref").disabled=isS;$("ref").required=!!op&&!isS;$("refHint").textContent=isS?"La référence est ignorée pour une saisie.":"Pas de référence à saisir pour une tournée de saisies.";
 $("tour").hidden=!isS;$("qtySaisie").disabled=!isS;
 $("locks").hidden=!ask;$("lockDetail").hidden=!spec;$("qtyLock").disabled=!spec;$("lock").disabled=!spec;$("lock").required=spec;
 $("noLock").setAttribute("aria-pressed",String(locker===false));$("yesLock").setAttribute("aria-pressed",String(locker===true));
}
function reset(){edit=null;locker=null;$("form").reset();$("date").value=dateNow();$("submit").textContent="Enregistrer l’intervention";$("cancel").hidden=true;sync();options()}
function load(r){view(false);edit=r.id;locker=needLock(r.op)?r.locks>0:null;
 for(const [id,val] of [["ref",r.ref],["op",r.op],["study",r.study],["client",r.client],["date",r.date],["qtySaisie",r.count],["qtyLock",r.locks||1],["lock",r.detail]])$(id).value=val;
 $("submit").textContent="Enregistrer la modification";$("cancel").hidden=false;sync();window.scrollTo(0,0)}
$("op").onchange=()=>{if(!needLock($("op").value))locker=null;sync();status("")};
$("study").oninput=options;
$("noLock").onclick=()=>{locker=false;$("lock").value="";$("qtyLock").value="1";sync();status("")};
$("yesLock").onclick=()=>{locker=true;sync();$("lock").focus()};
$("cancel").onclick=()=>{reset();status("")};
$("form").onsubmit=e=>{
 e.preventDefault();const op=$("op").value;
 if(op!=="Saisie"&&!$("ref").value.trim()){status("Indique la référence du dossier.");$("ref").focus();return}
 if(needLock(op)&&locker===null){status("Choisis « Pas de changement » ou « Ajouter une serrure ».");$("noLock").focus();return}
 const study=$("study").value.trim(),client=$("client").value.trim(),detail=needLock(op)&&locker?$("lock").value.trim():"";
 if(!study||!client||(needLock(op)&&locker&&!detail)){status("Complète les champs manquants.");return}
 const entry={id:edit||crypto.randomUUID(),date:$("date").value,study,client,op,ref:op==="Saisie"?"":$("ref").value.trim(),count:op==="Saisie"?Number($("qtySaisie").value):1,locks:detail?Number($("qtyLock").value):0,detail};
 const next=edit?rows.map(r=>r.id===edit?entry:r):[...rows,entry];
 if(save(next)){$("day").value=entry.date;reset();$("study").value=study;$("client").value=client;options();status("Intervention enregistrée.")}
};
$("saisieTab").onclick=()=>view(false);$("recapTab").onclick=()=>view(true);$("day").onchange=$("all").onchange=render;
$("demo").onclick=()=>{
 if(rows.some(r=>r.id.startsWith("demo-"))){$("day").value=dateNow();$("all").checked=true;view(true);return}
 const y=new Date();y.setDate(y.getDate()-1);const prev=[y.getFullYear(),String(y.getMonth()+1).padStart(2,"0"),String(y.getDate()).padStart(2,"0")].join("-");
 const demo=(i,o)=>({id:"demo-"+i,date:dateNow(),study:"Étude Démo",client:"Client A",op:"Reprise",ref:"TEST-"+(1040+i),count:1,locks:0,detail:"",...o});
 if(save([...rows,demo(1,{locks:2,detail:"cylindres 30/30"}),demo(2,{op:"Constat"}),demo(3,{op:"PVD"}),demo(4,{client:"Client B",op:"Saisie",count:5,ref:""}),demo(5,{date:prev,client:"Client C",op:"Visite"})])){$("all").checked=true;view(true);status("Exemples fictifs chargés. Rien n’a été envoyé dans Notes.")}
};
$("copy").onclick=async()=>{const {html,plain}=report(current());
 try{await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([html],{type:"text/html"}),"text/plain":new Blob([plain],{type:"text/plain"})})]);status("Récap copié. Colle-le dans une note d’essai pour vérifier les couleurs.")}catch{try{await navigator.clipboard.writeText(plain);status("Récap copié en texte simple : les couleurs ne sont pas incluses.")}catch{status("Copie indisponible. Tu peux sélectionner le texte du récap.")}}};
$("notes").onclick=()=>{const {html}=report(current());const url="shortcuts://run-shortcut?name="+encodeURIComponent("Publier interventions")+"&input=text&text="+encodeURIComponent(html);if(url.length>12000){status("Récap trop long : utilise le bouton Copier.");return}status("Raccourci demandé. Vérifie le résultat dans la note d’essai.");location.href=url};
$("day").value=dateNow();reset();render();
}