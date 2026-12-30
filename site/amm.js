"use strict";
const MAX = (1n << 64n) - 1n;
function u64(value) {
  if (!/^[0-9]{1,20}$/.test(value)) throw Error("Enter an unsigned 64-bit integer.");
  const n = BigInt(value);
  if (n > MAX) throw Error("Input exceeds u64 maximum.");
  return n;
}
function quote(x, y, tag, a, minimum) {
  const refused = (code, message, fee = null, out = null) => ({code,message,fee,out,x,y,changed:false});
  if ([x,y,a,minimum].some(v => typeof v !== "bigint" || v < 0n || v > MAX) || ![1,2].includes(tag))
    throw Error("Invalid u64 or direction.");
  if (a === 0n) return refused(6,"Zero input refused.");
  const rin = tag === 1 ? x : y, rout = tag === 1 ? y : x;
  const fee = (a/1000n)*3n + ((a%1000n)*3n)/1000n;
  const net = a-fee, denominator = rin+net;
  if (denominator === 0n || denominator > MAX) return refused("abort","Checked denominator overflow; no state change.", fee);
  const out = rout*net/denominator;
  if (out === 0n || out >= rout) return refused(7,"Insufficient virtual liquidity.",fee,out);
  if (out < minimum) return refused(5,"Minimum output not met.",fee,out);
  if (rin+a > MAX) return refused("abort","Checked reserve overflow; no state change.",fee,out);
  return {code:0,message:"Model accepted; no transaction created.",fee,out,x:tag===1?rin+a:rout-out,y:tag===1?rout-out:rin+a,changed:true};
}
if (typeof module !== "undefined") module.exports = {quote,u64};
if (typeof document !== "undefined") {
 const by = id => document.getElementById(id);
 const show = (id,value) => by(id).textContent = value === null || value === undefined ? "—" : String(value);
 let receipt = null;
 function run(e) {
  e?.preventDefault();
  receipt=null; by("copy").disabled=true;
  try {
    const x=u64(by("rx").value), y=u64(by("ry").value), a=u64(by("amount").value), minimum=u64(by("minout").value);
    const tag=Number(by("direction").value);
    const result=quote(x,y,tag,a,minimum);
    show("status", result.code === 0 ? "MODEL ACCEPTED" : "MODEL REFUSED");
    show("output",result.out);show("message",result.message);show("fee",result.fee);
    show("postx",result.x);show("posty",result.y);show("changed",result.changed ? "Yes (simulation only)" : "No");
    receipt=JSON.stringify({schema:"crust/amm-browser-model/v1",scope:"fictional integer model; not execution or proof",before:{x,y},instruction:{tag,a,minimum},result},(_,v)=>typeof v==="bigint"?String(v):v,2);
    by("copy").disabled=false;
  } catch (err) {
    show("status","INVALID INPUT");show("message",err.message);
    for(const id of ["output","fee","postx","posty","changed"])show(id,null);
  }
 }
 by("quote-form").addEventListener("submit",run);
 by("reset").addEventListener("click",()=>{by("quote-form").reset();run();});
 by("copy").addEventListener("click",async()=>{if(!receipt)return;try{await navigator.clipboard.writeText(receipt);show("copy","Copied model receipt");}catch{show("copy","Clipboard unavailable");}});
 by("quote-form").addEventListener("input",()=>{receipt=null;by("copy").disabled=true;show("status","NOT RUN");show("message","Input changed. Simulate to update the receipt.");for(const id of ["output","fee","postx","posty","changed"])show(id,null);});
 run();
 (async()=>{
  try {
   const response=await fetch("/amm-evidence.json",{cache:"no-store",credentials:"omit"});
   if(!response.ok)throw Error("Evidence unavailable.");
   const d=await response.json();
   if(d.schema!=="crust/amm-preview-evidence/v1"||d.status!=="author_reported_local_draft"||d.deployed!==false||d.independent_review!==false)throw Error("Unexpected evidence status.");
   if(![d.baseline.nolog,d.candidate.nolog,d.baseline.logged,d.candidate.logged,d.candidate.bytes,d.linked.calls,d.proof.checked,d.proof.total].every(Number.isFinite)||d.baseline.nolog<=0||d.candidate.nolog<0||d.candidate.nolog>d.baseline.nolog||d.proof.checked>d.proof.total)throw Error("Invalid evidence values.");
   if(!d.sources.every(s=>/^https:\/\/github\.com\/Solizardking\/Crust\/blob\/[a-f0-9]{40}\/[A-Za-z0-9_./-]+$/.test(s.url)&&/^[a-f0-9]{64}$/.test(s.sha256)))throw Error("Unpinned source.");
   show("baseline-nolog",d.baseline.nolog.toFixed(2));show("candidate-nolog",d.candidate.nolog.toFixed(2));
   show("saving",((1-d.candidate.nolog/d.baseline.nolog)*100).toFixed(1)+"% less non-log compute");
   show("logged","Logged swap: "+d.baseline.logged.toFixed(2)+" → "+d.candidate.logged.toFixed(2)+" CU. Both include two log calls.");
   by("bars").children[1].style.width=(d.candidate.nolog/d.baseline.nolog*100)+"%";
   show("calls",d.linked.calls);show("paths",d.proof.checked+" / "+d.proof.total);show("size",d.candidate.bytes.toLocaleString("en-US")+" B");
   show("snapshot","Pinned draft evidence • "+d.as_of+" UTC • Independent review pending");
   for (const s of d.sources) {
    const box=document.createElement("div");box.className="source";
    const link=document.createElement("a");link.href=s.url;link.textContent=s.label+" ↗";
    const hash=document.createElement("code");hash.textContent="SHA-256 "+s.sha256;box.append(link,hash);by("sources").append(box);
   }
   show("evidence-status","PINNED · DRAFT");
  } catch {show("evidence-status","UNAVAILABLE");show("saving","Pinned benchmark evidence unavailable; no fallback values.");}
 })();
}
