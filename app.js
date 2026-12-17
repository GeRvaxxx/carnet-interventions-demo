'use strict';
const OLD='carnet-interventions-atlas-v1', KEY='carnet-interventions-atlas-v2';
const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const validDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const TYPES=['PVD','Saisie','Constat','Reprise','Visite','Expulsion'];
const operationInfo=r=>[r.type,r.lock].filter(Boolean).join(' / ');
const make=(v,today=localDate())=>({id:v.id,ref:clean(v.ref,60),study:clean(v.study,80),type:clean(v.type??v.op,80),lock:clean(v.lock,140),date:validDay(v.date)?v.date:today});
const fromOld=v=>make({...v,lock:v.detail?(v.locks>1?v.locks+' × ':'')+v.detail:''});
function grouped(rows,date){
 const m=new Map();for(const r of rows){if(r.date!==date)continue;const key=r.study.toLocaleLowerCase('fr');if(!m.has(key))m.set(key,{study:r.study||'Étude non renseignée',rows:[]});m.get(key).rows.push(r)}
 return Array.from(m.values()).sort((a,b)=>a.study.localeCompare(b.study,'fr'));
}
if(typeof module!=='undefined')module.exports={make,fromOld,grouped,validDay,operationInfo};
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const node=(tag,text,klass)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(klass)e.className=klass;return e};
 const msg=t=>{$('status').textContent=t};
 let rows=[], edit=null;
 try{
  const present=localStorage.getItem(KEY), old=JSON.parse(localStorage.getItem(OLD)||'[]');
  const data=present===null?old:JSON.parse(present);
  const oldTypes=new Map(Array.isArray(old)?old.filter(v=>v&&typeof v.id==='string').map(v=>[v.id,v.op]):[]);
  if(Array.isArray(data))rows=data.filter(v=>v&&typeof v.id==='string').map(v=>present===null?fromOld(v):make({...v,type:v.type??oldTypes.get(v.id)}));
 }catch{}
 function view(recap){$('saisie').hidden=recap;$('recap').hidden=!recap;$('saisieTab').setAttribute('aria-pressed',String(!recap));$('recapTab').setAttribute('aria-pressed',String(recap));if(recap)render()}
 function render(){
  const day=$('day').value, groups=grouped(rows,day), list=$('preview');list.replaceChildren();
  if(!groups.length){list.append(node('p',day?'Aucune opération enregistrée à cette date.':'Choisis une date pour afficher les opérations.','card empty'));return}
  const total=groups.reduce((sum,g)=>sum+g.rows.length,0);
  list.append(node('p',total+(total===1?' opération':' opérations'),'summary'));
  for(const g of groups){
   const section=node('section',null,'card study'), head=node('header',null,'study-head'), ul=node('ul',null,'rows');
   head.append(node('h3',g.study),node('span',String(g.rows.length)+(g.rows.length===1?' opération':' opérations')));section.append(head,ul);
   for(const r of g.rows){
    const row=node('li',null,'row'), info=node('div'), label=node('strong',r.ref||'Sans référence','reference'), b=node('button','Modifier','edit');
    if(r.ref)info.append(node('span','Référence','ref-label'));
    info.append(label);
    const details=operationInfo(r);
    if(details)info.append(node('p',details,'op-info'));
    b.type='button';b.setAttribute('aria-label','Modifier '+(r.ref?'la référence '+r.ref:'l’opération sans référence'));b.onclick=()=>load(r);
    row.append(info,b);ul.append(row);
   }
   list.append(section);
  }
 }
 function updateStudies(){$('studies').replaceChildren(...Array.from(new Set(rows.map(r=>r.study).filter(Boolean))).map(s=>{const el=node('option');el.value=s;return el}))}
 function syncType(){const other=$('opType').value==='other';$('otherField').hidden=!other;$('otherType').disabled=!other;$('otherType').required=other}
 $('opType').onchange=()=>{syncType();if($('opType').value==='other')$('otherType').focus()};
 function reset(date=localDate()){edit=null;$('form').reset();$('date').value=date;$('titreSaisie').textContent='Ajouter une opération';$('save').textContent='Ajouter au récapitulatif';$('cancel').hidden=true;syncType();updateStudies()}
 function load(r){edit=r.id;for(const k of ['ref','study','lock','date'])$(k).value=r[k];$('opType').value=TYPES.includes(r.type)?r.type:r.type?'other':'';$('otherType').value=$('opType').value==='other'?r.type:'';syncType();$('titreSaisie').textContent='Modifier une opération';$('save').textContent='Enregistrer la modification';$('cancel').hidden=false;msg('');view(false);$('ref').focus()}
 $('form').onsubmit=e=>{
  e.preventDefault();
  const entry=make({id:edit||crypto.randomUUID(),ref:$('ref').value,study:$('study').value,type:$('opType').value==='other'?$('otherType').value:$('opType').value,lock:$('lock').value,date:$('date').value});
  const next=edit?rows.map(r=>r.id===edit?entry:r):[...rows,entry];
  try{localStorage.setItem(KEY,JSON.stringify(next));rows=next}catch{msg('Impossible d’enregistrer sur cet appareil. Rien n’a été ajouté.');return}
  $('day').value=entry.date;reset();view(true);msg('Opération enregistrée.');
 };
 $('cancel').onclick=()=>{reset();view(true);msg('')};
 $('saisieTab').onclick=()=>{view(false);msg('')};$('recapTab').onclick=()=>{view(true);msg('')};$('day').onchange=()=>{render();msg('')};
 $('day').value=localDate();reset();render();
}