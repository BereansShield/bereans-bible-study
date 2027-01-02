/* Bereans Shield beta study-data preservation. No network, account credentials, or storage writes. */
(function(root){
"use strict";
const FORMAT="bereans-study-backup-encrypted-v1", INNER="bereans-study-commentary-beta";
const ITERATIONS=600000, LIMIT=4*1024*1024, FILE_LIMIT=6*1024*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
const plain=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function fail(msg){throw new Error(msg)}
function checkState(value,depth=0){
 if(depth>25)fail("Backup nesting is too deep.");
 if(value===null||typeof value==="boolean"||typeof value==="string"||(typeof value==="number"&&Number.isFinite(value)))return;
 if(!Array.isArray(value)&&!plain(value))fail("Invalid backup data.");
 for(const k of Object.keys(value)){
  if(["__proto__","prototype","constructor"].includes(k))fail("Unsafe backup key.");
  checkState(value[k],depth+1);
 }
}
function payload(state){
 if(!plain(state))fail("Study data is unavailable.");
 checkState(state);
 const bytes=encoder.encode(JSON.stringify({format:INNER,state}));
 if(bytes.length>LIMIT)fail("Backup exceeds the 4 MiB data limit. Keep your original device data.");
 return bytes;
}
function passCheck(pass){if(typeof pass!=="string"||pass.length<16||pass.length>256||!pass.trim())fail("Use a unique backup passphrase of 16–256 characters.");}
function encode64(bytes){let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)}
function decode64(s,max){
 if(typeof s!=="string"||s.length>Math.ceil(max/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))fail("Invalid backup encoding.");
 let b;try{b=Uint8Array.from(atob(s),c=>c.charCodeAt(0))}catch{fail("Invalid backup encoding.")}
 if(b.length>max||encode64(b)!==s)fail("Invalid backup encoding.");
 return b;
}
async function derive(pass,salt){
 const key=await root.crypto.subtle.importKey("raw",encoder.encode(pass),"PBKDF2",false,["deriveKey"]);
 return root.crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS},key,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function params(iv){return {name:"AES-GCM",iv,additionalData:encoder.encode(FORMAT),tagLength:128}}
async function encryptState(state,pass){
 passCheck(pass);const bytes=payload(state),salt=root.crypto.getRandomValues(new Uint8Array(16)),iv=root.crypto.getRandomValues(new Uint8Array(12));
 const key=await derive(pass,salt);
 const ct=new Uint8Array(await root.crypto.subtle.encrypt(params(iv),key,bytes));
 bytes.fill(0);
 return JSON.stringify({format:FORMAT,kdf:"PBKDF2-SHA256",iterations:ITERATIONS,cipher:"AES-256-GCM",salt:encode64(salt),iv:encode64(iv),ciphertext:encode64(ct)});
}
async function decryptState(text,pass){
 passCheck(pass);
 if(typeof text!=="string"||text.length>FILE_LIMIT)fail("Backup file is too large.");
 let e;try{e=JSON.parse(text)}catch{fail("Not an encrypted Study Center backup.")}
 if(!plain(e)||Object.keys(e).sort().join(",")!=="cipher,ciphertext,format,iterations,iv,kdf,salt"||e.format!==FORMAT||e.kdf!=="PBKDF2-SHA256"||e.iterations!==ITERATIONS||e.cipher!=="AES-256-GCM")fail("Unsupported encrypted backup format.");
 const salt=decode64(e.salt,16),iv=decode64(e.iv,12),ct=decode64(e.ciphertext,LIMIT+16);
 if(salt.length!==16||iv.length!==12||ct.length<16)fail("Invalid backup parameters.");
 let raw;try{raw=await root.crypto.subtle.decrypt(params(iv),await derive(pass,salt),ct)}catch{fail("Incorrect passphrase or damaged backup.")}
 let b;
 const buffer=new Uint8Array(raw);
 try{b=JSON.parse(decoder.decode(buffer))}catch{fail("Invalid decrypted Study Center data.")}finally{buffer.fill(0)}
 if(!plain(b)||Object.keys(b).sort().join(",")!=="format,state"||b.format!==INNER||!plain(b.state))fail("Unsupported study-data format.");
 checkState(b.state);
 return b.state;
}
function inventory(s){
 const entries=k=>plain(s[k])?Object.values(s[k]):[];
 const records=k=>Array.isArray(s[k])?s[k]:[];
 const nonempty=v=>typeof v==="string"&&v.trim().length>0;
 const keys=Object.keys(s);
 return {
  "Verse notes":entries("verseNotes").filter(nonempty).length,
  "Verse bookmarks":entries("bibleMarks").filter(Boolean).length,
  "Verse highlights":entries("verseColors").filter(nonempty).length,
  "Notebook notes":records("notebooks").reduce((n,x)=>n+(Array.isArray(x?.notes)?x.notes.length:0),0),
  "Reflection journal entries":records("reflectionEntries").length,
  "Prayer journal entries":Array.isArray(s.prayerEntries)?s.prayerEntries.length:records("prayers").length,
  "Devotional journal entries":records("devotionalEntries").length,
  "Lesson sections and extra lessons completed":keys.filter(k=>/^(done|extraDone)\d+$/.test(k)&&s[k]===true).length,
  "Lesson answers and reflections":keys.filter(k=>/^(answer|extraAnswer|extraApply|extraJournal)\d+$/.test(k)&&nonempty(s[k])).length,
  "Reading plan completions":entries("planProgress").reduce((n,p)=>n+(plain(p)?Object.values(p).filter(Boolean).length:0),0)+keys.filter(k=>/^reading\d+$/.test(k)&&s[k]===true).length,
  "Recent reading history entries":records("readingHistory").length
 };
}
const api={encryptState,decryptState,inventory};
if(typeof module==="object"&&module.exports){module.exports=api;return}
function mount(){
 const host=document.getElementById("settings");if(!host||document.getElementById("encryptedStudyBackup"))return;
 const make=(tag,txt,parent)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;parent.appendChild(e);return e};
 const card=make("article","",host);card.id="encryptedStudyBackup";
 make("h3","Migration backup · encrypted",card);
 make("p","Protect your own notes, highlights, journals, bookmarks, lessons and preferences before the final account upgrade. This backup stays on your device; it is not uploaded or linked to a beta account. Shared devices may contain another person's study data.",card);
 const ownLabel=make("label","",card),own=make("input","",ownLabel);own.type="checkbox";ownLabel.append(" I confirm the study data on this device belongs to me.");
 const passLabel=make("label","Unique backup passphrase (at least 16 characters)",card),pass=make("input","",passLabel);pass.type="password";pass.autocomplete="new-password";pass.maxLength=256;
 const repeatLabel=make("label","Confirm backup passphrase (export only)",card),repeat=make("input","",repeatLabel);repeat.type="password";repeat.autocomplete="new-password";repeat.maxLength=256;
 make("p","Keep this passphrase separate from the file. It cannot be recovered by Bereans Shield. Do not use your account password or beta login code.",card);
 const exp=make("button","Export encrypted backup",card);exp.type="button";
 const fLabel=make("label","Select encrypted backup to verify",card),file=make("input","",fLabel);file.type="file";file.accept=".bsstudy,.json,application/json";
 const verify=make("button","Verify backup and preview records",card);verify.type="button";
 const status=make("p","",card);status.setAttribute("role","status");const list=make("ul","",card);const info=make("p","Verification is read-only. It does not restore, merge or erase entries. Final-account import is not enabled yet.",card);
 let busy=false,epoch=0;
 const clear=()=>{epoch++;pass.value="";repeat.value="";file.value="";list.replaceChildren();status.textContent="";own.checked=false};
 window.addEventListener("pagehide",clear);
 function display(counts){list.replaceChildren();for(const [k,v] of Object.entries(counts))make("li",k+": "+v,list)}
 async function run(fn){if(busy)return;busy=true;exp.disabled=verify.disabled=true;list.replaceChildren();status.textContent="Working locally…";const gen=epoch;try{await fn(()=>gen===epoch)}catch(e){if(gen===epoch)status.textContent=e.message}finally{busy=false;exp.disabled=verify.disabled=false;pass.value=repeat.value=""}}
 exp.onclick=()=>run(async current=>{
  if(!own.checked)fail("Confirm that these are your own study records.");
  if(pass.value!==repeat.value)fail("Passphrases do not match.");
  if(typeof state==="undefined")fail("Study state unavailable.");
  // Snapshot the live, existing beta state, including the verse-color mirror already loaded by the app.
  const snapshot=JSON.parse(JSON.stringify(state)),secret=pass.value;
  const text=await encryptState(snapshot,secret);
  if(!current())return;
  const a=document.createElement("a"),url=URL.createObjectURL(new Blob([text],{type:"application/json"}));a.href=url;a.download="bereans-study-"+new Date().toISOString().slice(0,10)+".bsstudy";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  display(inventory(snapshot));status.textContent="Encrypted backup prepared. Check your downloads and keep the file and passphrase safe.";
 });
 verify.onclick=()=>run(async current=>{
  if(!own.checked)fail("Confirm this is your own backup.");
  let f=file.files[0];if(!f)fail("Select an encrypted backup.");if(f.size>FILE_LIMIT)fail("Backup file is too large.");
  const restored=await decryptState(await f.text(),pass.value);
  if(!current())return;display(inventory(restored));status.textContent="Backup decrypted and verified. No study records were changed.";
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})(globalThis);
