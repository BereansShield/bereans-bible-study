(()=>{
'use strict'
const frame=document.getElementById('wordFrame')
const books=window.bereansTagged.books
const valid=k=>typeof k==='string'&&/^\d+:\d+:\d+$/.test(k)&&(()=>{const [b,c,v]=k.split(':').map(Number);return !!books[b]?.chapters[c]?.[v]})()
let pending=null
window.studyBridge={
 beta:true,
 read:()=>({
  theme:bsTheme(),
  notes:state.verseNotes||{},pins:Object.keys(state.bibleMarks||{}).filter(k=>state.bibleMarks[k]),
  colors:state.verseColors||{},position:state.biblePosition,
  last:valid(state.studyWordPosition)?state.studyWordPosition:null
 }),
 write:(s,b,c)=>{
  if(!valid(s.last))return
  const [book,chapter]=s.last.split(':').map(Number)
  if(book!==b||chapter!==c)return
  // Persist in the beta center only; the shell owns its isolated keys.
  save('verseNotes',s.notes)
  save('verseColors',s.colors)
  save('bibleMarks',Object.fromEntries(s.pins.map(k=>[k,true])))
  save('studyWordPosition',s.last)
  if(state.biblePosition?.join(':')!==b+':'+c){
   save('biblePosition',[b,c]);window.recordReading?.(b,c)
  }
 },
 setTheme:mode=>setBSTheme(mode),
 syncTheme:mode=>frame.contentWindow?.setStudyTheme?.(mode),
 canLeave:()=>frame.contentWindow?.closeReaderDialog?.()!==false,
 home:()=>{show('home');closeMobileNavigation()},
 importBackup:next=>{
  const textEntries=o=>Object.fromEntries(Object.entries(o||{}).filter(([k,v])=>valid(k)&&typeof v==='string'&&v.trim()))
  const pins=Object.fromEntries((Array.isArray(next.pins)?next.pins:[]).filter(valid).map(k=>[k,true]))
  save('verseNotes',{...textEntries(next.notes),...state.verseNotes})
  save('verseColors',{...textEntries(next.colors),...state.verseColors})
  save('bibleMarks',{...pins,...state.bibleMarks})
  // Reload the reader so its in-memory state reflects the merged beta entries.
  frame.contentWindow.location.reload()
 }
}
function dispatch(){
 frame.contentWindow?.setStudyTheme?.(bsTheme())
 if(pending!==null&&typeof frame.contentWindow?.openReference==='function'){
  const ref=pending;pending=null;frame.contentWindow.openReference(ref)
 }
}
window.openStudyReference=r=>{show('reader');closeMobileNavigation();pending=String(r);dispatch()}
frame.addEventListener('load',dispatch)
frame.src='./reader.html';
const resume=()=>{
 const k=state.studyWordPosition;
 const [b,c,v]=valid(k)?k.split(':').map(Number):[42,0,0];
 window.openStudyReference(books[b].name+' '+(c+1)+':'+(v+1))
}
document.getElementById('tabreader').onclick=resume;
const ref=new URLSearchParams(location.hash.slice(1)).get('ref');
if(ref)window.openStudyReference(ref);
})();
