/* Run from repo root: node --test tests/commentary-beta-integration.test.cjs
 * BETA_TEST_PARTIAL=1 is for local source-only checks; it is not a release validation.
 */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const base=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(base,p),'utf8');
const shell=read('commentary-beta/index.html'),reader=read('commentary-beta/reader.html'),bridge=read('commentary-beta/study-embed.js'),partial=process.env.BETA_TEST_PARTIAL==='1';
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(s=>s.trim());
const books=Array.from({length:66},(_,i)=>({name:i===42?'John':'Book '+i,chapters:[['v1','v2']]}));
const plain=o=>JSON.parse(JSON.stringify(o));
const noteKey='42:0:0',second='42:0:1';
test('approved center features, syntax, isolated assets, and reader host',()=>{
 for(const text of [shell,reader])for(const script of scripts(text))new vm.Script(script);
 new vm.Script(bridge);
 for(const id of ['home','study','journal','prayer','memory','library','reader','devotional','reading','dictionary','topics','resources','notebooks','sources','settings'])assert.match(shell,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(shell,/id="betaStudyNow"/);assert.match(shell,/BIBLE STUDY CENTER · BETA/);
 assert.match(shell,/src="\.\.\/icon-512\.png"/);assert.match(reader,/src="\.\.\/icon-512\.png"/);
 assert.match(reader,/img-src 'self' data:/);assert.match(reader,/studyBridge\?\.beta===true/);
 assert.match(reader,/data\//);assert.match(bridge,/frame\.src='\.\/reader\.html'/);
 assert.doesNotMatch(shell,/['"](?:bereansStudy1|bereansVerseColors18)['"]/);
 assert.doesNotMatch(shell,/serviceWorker\.register/);
 assert.match(shell,/format:'bereans-study-commentary-beta'/);
 assert.match(reader,/bereans\.commentary\.beta\.reader\.v2/);
 assert.match(shell,/Final doctrinal and editorial review is pending/);
 assert.match(reader,/PROVISIONAL DRAFT/);
 if(!partial){
  const ignore=read('.assetsignore');
  for(const p of ['index.html','reader.html','study-embed.js','manifest.webmanifest'])assert.ok(ignore.includes('!/commentary-beta/'+p),p);
  for(const p of ['icon-512.png','kjv-tagged.js','strongs-greek.js','strongs-hebrew.js','cross-references.js','treasury-kjv.js','easton.js','platform-links.js'])assert.ok(fs.existsSync(path.join(base,p)),p);
 }
});
test('Study Center tools avoid redundant links while preserving lesson and reader routes',()=>{
 const navStart=shell.indexOf('const tabs='),navEnd=shell.indexOf(';',navStart);
 const showStart=shell.indexOf('function show(id,resetScroll=true)'),buildStart=shell.indexOf('Object.entries(tabs).forEach',showStart),buildEnd=shell.indexOf('data.forEach',buildStart);
 assert.ok(navStart>=0&&navEnd>navStart&&showStart>=0&&buildStart>showStart&&buildEnd>buildStart);
 const sections=Object.fromEntries(['home','study','journal','prayer','memory','library','reader','devotional','reading','dictionary','topics','resources','notebooks','sources','settings'].map(k=>[k,{hidden:false}]));
 const buttons={};
 const state={lastTab:'home'};
 const document={getElementById:id=>id==='studyMenuGrid'?{append:b=>buttons[b.id]=b}:sections[id]||buttons[id],createElement:()=>({classList:{toggle(){}},onclick:null,setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}})};
 const context={document,nav:{append:b=>buttons[b.id]=b},state,navReady:false,save:(k,v)=>state[k]=v,pageTop:()=>{}};
 vm.runInNewContext(shell.slice(navStart,navEnd+1)+shell.slice(showStart,buildEnd)+';show("study");',context);
 assert.equal(buttons.tabstudy,undefined);assert.equal(buttons.tabhome.textContent,'Study Center Home');assert.equal(sections.study.hidden,false);assert.equal(sections.home.hidden,true);
 assert.equal(buttons.tabreader['aria-label'],'Study the Word');assert.equal(Object.keys(buttons).length,14);assert.match(shell,/onclick="show\('study'\)">Begin \/ continue study/);
 assert.doesNotMatch(bridge,/betaStudyNow/);
});
test('reader has stable navigation outside the only scroll pane',()=>{
 assert.match(reader,/body>header,body>\.tools\{position:relative;top:auto;flex:none;z-index:auto\}/);
 assert.match(reader,/#readerScroll\{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scroll-padding-top:12px\}/);
 const header=reader.indexOf('<header>'),toolbar=reader.indexOf('<div class="tools">'),pane=reader.indexOf('<div id="readerScroll"'),notice=reader.indexOf('<aside class="beta-banner"'),main=reader.indexOf('<main>'),end=reader.indexOf('</footer>');
 assert.ok(header<toolbar&&toolbar<pane&&pane<notice&&notice<main&&main<end);
 assert.doesNotMatch(reader,/ResizeObserver|window\.scrollY|\.scrollIntoView\(|--reader-header-height/);
 assert.match(shell,/body:has\(#reader:not\(\[hidden\]\)\)>#centerLayout\{display:none\}/);
 const start=reader.indexOf('function scrollReaderTo('),finish=reader.indexOf('function visit(',start);
 let top=340, calls=[];
 const paneNode={get scrollTop(){return top},getBoundingClientRect:()=>({top:184}),scrollTo:(x,y)=>calls.push([x,y])};
 const scroll=vm.runInNewContext(reader.slice(start,finish)+';scrollReaderTo',{$:id=>{assert.equal(id,'readerScroll');return paneNode}});
 scroll({getBoundingClientRect:()=>({top:390})});scroll();scroll({getBoundingClientRect:()=>({top:-900})});
 assert.deepEqual(calls,[[0,534],[0,0],[0,0]]);
 assert.match(reader,/if\(panel\)scrollReaderTo\(panel\)/);
 assert.match(reader,/else scrollReaderTo\(current\(\)===1\?null:/);
});
test('center header and menus remain outside its scrolling content; reader is separate',()=>{
 assert.match(shell,/#centerWorkspace>header\{position:relative;top:auto;flex:none;z-index:3\}/);
 assert.match(shell,/#centerContent\{flex:1 1 0;min-width:0;min-height:0;width:100%;max-width:none;margin:0 auto;overflow-y:auto/);
 assert.match(shell,/#centerLayout\{position:relative;display:flex;flex:1 1 0;min-height:0;overflow:hidden\}/);
 assert.match(shell,/<main id="centerContent"[^>]*>/);
 assert.match(shell,/<\/main><nav id="nav"[^>]*>/);assert.match(shell,/<\/nav><\/div><\/div><section id="reader"/);
 assert.match(shell,/centerPane\.scrollTo\(\{top:0,left:0/);
 assert.match(shell,/const y=centerPane\.scrollTop/);
 assert.match(shell,/centerPane\.scrollTo\(0,y\)/);
 assert.doesNotMatch(shell,/window\.scrollY|window\.scrollTo\(|new ResizeObserver/);
});
test('one collapsible sidebar preserves platform routes',()=>{
 const a=shell.indexOf('<aside id="sideNavigation"'),b=shell.indexOf('<main id="centerContent"');
 const sidebar=shell.slice(a,b);
 assert.ok(a>=0&&b>a);assert.match(sidebar,/id="platformSwitcher"/);assert.doesNotMatch(sidebar,/id="nav"/);
 assert.match(shell,/id="menuToggle"[^>]*aria-controls="sideNavigation"/);
 assert.match(shell,/body.menuClosed #sideNavigation\{display:none\}/);
 assert.match(shell,/side.inert=closed&&compactNav.matches/);
 assert.match(shell,/b.disabled=true;b.setAttribute\('aria-disabled','true'\)/);
 assert.match(shell,/const compactNav=window.matchMedia\('\(max-width:700px\)'\)/);
 assert.match(shell,/closeMobileNavigation\(\)/);
 assert.match(shell,/<\/main><nav id="nav"/);
});
test('reference layout keeps platform sidebar separate from collapsible gold study navigation',()=>{
 assert.match(shell,/data-platform="Bible Study" aria-current="page" aria-controls="home"/);
 assert.match(shell,/bar.querySelectorAll\(':scope > button\[data-platform\]'\)/);
 assert.match(shell,/if\(name==='Bible Study'\)\{b.addEventListener\('click',\(\)=>\{show\('home'\);closeMobileNavigation\(\)\}\);continue\}/);
 const a=shell.indexOf('<section id="home"'),b=shell.indexOf('<section id="study"');
 assert.ok(a>=0&&b>a);assert.doesNotMatch(shell.slice(a,b),/<nav id="nav"/);
 assert.doesNotMatch(shell,/<div class="sideGroupLabel">Study Center<\/div>|toggleStudyMenu|studyChevron/);
 assert.match(shell,/#studyMenuGrid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);assert.match(shell,/studyToggle.onclick=\(\)=>setStudyMenu\(!studyMenuClosed\)/);assert.match(shell,/centerPane.inert=!closed&&compactNav.matches/);
 assert.match(shell,/if\(k==='study'\)return/);
});
test('previous beta migration is read-only, preserves notes and ignores production',()=>{
 const start=shell.indexOf('let state={};'),end=shell.indexOf('try{const mirror=',start);
 assert.ok(start>=0&&end>start);
 const run=shell.slice(start,end)+'\nstate';
 const prior={last:noteKey,theme:'night',notes:{[noteKey]:'prior','99:0:0':'invalid'},colors:{[noteKey]:'gold',[second]:'invalid'},pins:[noteKey,'invalid']};
 const prod={verseNotes:{[noteKey]:'production'}};
 const storage={'bereans.commentary.beta.v1':JSON.stringify(prior),'bereansStudy1':JSON.stringify(prod)};
 let reads=[],writes=[];
 const localStorage={getItem(k){reads.push(k);return storage[k]||null},setItem(k,v){writes.push(k);storage[k]=v}};
 const context={window:{bereansTagged:{books}},localStorage,console};
 const migrated=plain(vm.runInNewContext(run,{...context}));
 assert.deepEqual(migrated.verseNotes,{[noteKey]:'prior'});
 assert.deepEqual(migrated.verseColors,{[noteKey]:'gold'});
 assert.deepEqual(migrated.bibleMarks,{[noteKey]:true});
 assert.equal(migrated.studyWordPosition,noteKey);assert.equal(migrated.night,true);
 assert.deepEqual(writes,[]);assert.ok(!reads.includes('bereansStudy1'));
 assert.equal(storage['bereans.commentary.beta.v1'],JSON.stringify(prior));assert.equal(storage.bereansStudy1,JSON.stringify(prod));
 storage['bereans.commentary.beta.center.v1']=JSON.stringify({verseNotes:{[noteKey]:'new beta'}});
 reads=[];
 assert.deepEqual(plain(vm.runInNewContext(run,{...context})),{verseNotes:{[noteKey]:'new beta'}});
 assert.deepEqual(reads,['bereans.commentary.beta.center.v1']);
});
test('beta bridge routes scripture and theme, writes isolated state, merges backups without replacing current notes',()=>{
 const called=[],state={verseNotes:{[noteKey]:'keep'},verseColors:{[noteKey]:'gold'},bibleMarks:{[noteKey]:true},studyWordPosition:noteKey};
 const frame={contentWindow:{setStudyTheme:m=>called.push(['theme',m]),openReference:r=>called.push(['ref',r]),location:{reload:()=>called.push(['reload'])}},addEventListener:()=>{}};
 const nodes={wordFrame:frame,tabreader:{}};
 const window={bereansTagged:{books},recordReading:(...args)=>called.push(['reading',...args])};
 const context={window,document:{getElementById:id=>nodes[id]},state,save:(k,v)=>state[k]=v,bsTheme:()=> 'day',setBSTheme:m=>called.push(['setTheme',m]),show:id=>called.push(['show',id]),menuState:closed=>called.push(['menu',closed]),closeMobileNavigation:()=>called.push(['menu',true]),location:{hash:''},URLSearchParams};
 vm.runInNewContext(bridge,context);
 assert.equal(window.studyBridge.beta,true);assert.equal(frame.src,'./reader.html');
 nodes.tabreader.onclick();assert.ok(called.some(x=>x[0]==='ref'&&x[1]==='John 1:1'));
 window.studyBridge.write({last:noteKey,notes:{[noteKey]:'updated'},pins:[noteKey],colors:{[noteKey]:'blue'}},42,0);
 assert.equal(state.verseNotes[noteKey],'updated');assert.equal(state.verseColors[noteKey],'blue');
 window.studyBridge.importBackup({notes:{[noteKey]:'old',[second]:'new'},colors:{[noteKey]:'pink'},pins:[second]});
 assert.equal(state.verseNotes[noteKey],'updated');assert.equal(state.verseNotes[second],'new');assert.equal(state.verseColors[noteKey],'blue');assert.ok(state.bibleMarks[second]);assert.ok(called.some(x=>x[0]==='reload'));
 window.studyBridge.setTheme('night');window.studyBridge.home();assert.ok(called.some(x=>x[0]==='setTheme'&&x[1]==='night'));assert.ok(called.some(x=>x[0]==='show'&&x[1]==='home'));
});
test('commentary data matches Scripture chapter and verse counts',()=>{
 const c={window:{}};vm.runInNewContext(read('kjv-tagged.js'),c);
 const k=c.window.bereansTagged.books;assert.equal(k.length,66);
 const indices=partial?[42]:Array.from({length:66},(_,i)=>i);
 let verses=0;
 for(const b of indices){
  const a=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(base,'commentary-beta/data',String(b).padStart(2,'0')+'.bin'))));
  assert.equal(a.length,k[b].chapters.length);
  a.forEach((ch,i)=>{assert.equal(ch.length,k[b].chapters[i].length);for(const row of ch){assert.equal(row.length,8);assert.ok(row.every(x=>typeof x==='string'&&x.trim()));verses++}});
 }
 if(!partial)assert.equal(verses,31102);
 else assert.ok(verses>0);
});
