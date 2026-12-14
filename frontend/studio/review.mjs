import {logout} from './session.mjs'
import {diff,paired,lines} from './diff.mjs'
const $=id=>document.getElementById(id),all=q=>document.querySelectorAll(q),main=document.querySelector('main')
const make=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
const btn=(label,fn,cls)=>{const b=make('button',label,cls);b.onclick=fn;return b}
const msg=text=>make('div',text,'msg')
const short=s=>s.slice(0,7),baseName=path=>path.split('/').at(-1)
const small=()=>window.innerWidth<=850
if(['#audio','#visual','#workers','#deploy','#runs'].includes(location.hash))location.replace('/lab'+location.hash)
let compact=false
let repo='',token='',branch='main',branches=[],commits=[],base='',head='',source=[],active,tabs=[],rows=[],reviewed=new Set(),panel='overview',view='changes',mode=small()?'inline':'split',generation=0,loading=0,filter=''
const sessionMarks=new Map()
const safeStore=(k,v)=>{if(token||repo===mirror){if(v===undefined)return sessionMarks.get(k);sessionMarks.set(k,v);return}try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{}}
async function gh(path){
 const res=await fetch('https://api.github.com/repos/'+repo+path,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{}})
 if(!res.ok)throw Error('GitHub '+res.status+' · 저장소 이름, 토큰의 Contents 읽기 권한과 API 한도를 확인하세요.')
 return res.json()
}
const key=()=>['sori-lab',repo||'lab',branch,base,head].join(':')
const changed=f=>f.status!==' '
function status(f){return f.before===null?'A':f.after===null?'D':f.before===f.after?' ':'M'}
function reset(){
 generation++;loading++;tabs=[];source=[];active=null;rows=[];filter='';reviewed.clear()
 for(let id of ['code','tree','controls','tabs','panel','versions','path','summary','progress','revision'])$(id).replaceChildren()
 $('mark').disabled=true;$('state').textContent='불러오는 중…'
}
async function local(){
 reset();const gen=generation
 sessionMarks.clear();token='';repo='';branch='main';base='11e76d8';head='deployed';commits=[];branches=[]
 const files=await (await fetch('/source.json')).json()
 if(gen!==generation)return
 source=files.map(f=>({...f,status:status(f)}));$('repo').textContent='Lab 소스  ▾'
 ready()
}
async function remote(b='main',end='',start=''){
 if(repo===mirror)return sync(end,start)
 reset();const gen=generation
 branch=b
 const [list,hist]=await Promise.all([gh('/branches?per_page=100'),gh('/commits?per_page=40&sha='+encodeURIComponent(b))])
 if(gen!==generation)return
 branches=list;commits=hist
 head=end||hist[0].sha
 const current=hist.find(c=>c.sha===head)
 base=start||current?.parents[0]?.sha||''
 if(head===base)throw Error('기준과 대상이 같습니다. 다른 커밋을 고르세요.')
 const getTree=async sha=>{
  if(!sha)return []
  const treeSha=hist.find(c=>c.sha===sha)?.commit.tree?.sha||sha
  const tree=await gh('/git/trees/'+treeSha+'?recursive=1')
  if(tree.truncated)throw Error('저장소가 커서 트리 전체를 불러올 수 없습니다.')
  return tree.tree.filter(t=>t.type==='blob')
 }
 const [old,next]=await Promise.all([getTree(base),getTree(head)])
 if(gen!==generation)return
 const entries=new Map()
 for(const f of old)entries.set(f.path,{path:f.path,old:f})
 for(const f of next)entries.set(f.path,{...entries.get(f.path),path:f.path,next:f})
 source=[...entries.values()].map(f=>({...f,status:!f.old?'A':!f.next?'D':f.old.sha===f.next.sha?' ':'M'}))
 $('repo').textContent=repo.split('/')[1]+'  ▾'
 ready()
}
function ready(){
 reviewed=new Set(JSON.parse(safeStore(key())||'[]'))
 $('state').textContent=(repo?repo+' / '+branch:'공개 Lab 코드 · 배포본')+'　'+source.length+' files'
 $('revision').textContent=(base?short(base):'∅')+' → '+short(head)
 const f=source.find(f=>changed(f)&&/\.(md|rs|js|mjs|ts|html|yml|json|toml)$/.test(f.path)&&(!f.next||f.next.size<160000))||source.find(changed)||source[0]
 view=source.some(changed)?'changes':'files'
 if(f)openFile(f,true);else{$('code').replaceChildren(msg('표시할 파일이 없습니다.'));side()}
}
async function run(fn){
 try{await fn()}catch(e){$('state').textContent=e.message;$('code').replaceChildren(msg(e.message));$('controls').replaceChildren(btn('공개 배포본 열기',()=>run(local)));$('error').textContent=e.message}
}
async function blob(f){
 if(!f)return ''
 if(f.size>400000)throw Error('400 KB를 초과하는 파일은 원본에서 확인하세요.')
 const raw=await gh('/git/blobs/'+f.sha)
 const bytes=Uint8Array.from(atob(raw.content),x=>x.charCodeAt(0))
 if(bytes.includes(0))throw Error('바이너리 파일입니다.')
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('UTF-8 텍스트만 표시합니다.')}
}
async function openFile(f,initial=false){
 const id=++loading
 if(small()&&!initial)main.classList.remove('open')
 active=f;rows=[];if(!tabs.includes(f))tabs.push(f)
 $('path').textContent=f.path;$('code').replaceChildren(msg('파일을 여는 중…'))
 $('compact').disabled=true;$('mark').disabled=true;$('summary').replaceChildren();$('versions').replaceChildren();$('panel').replaceChildren()
 tabBar();side()
 try{
  if(f.after===undefined){
   const [a,b]=await Promise.all([blob(f.old),changed(f)?blob(f.next):Promise.resolve(null)])
   if(id!==loading)return
   f.before=a;f.after=b??a
  }
  if(id!==loading)return
  const a=f.before||'',b=f.after||''
  if(lines(a).length+lines(b).length>14000)throw Error('14,000줄을 초과하는 비교입니다.')
  rows=diff(a,b)
  if(!changed(f))mode='full'
  else if(mode==='full')mode=small()?'inline':'split'
  if(f.status==='A'||f.status==='D')mode='inline'
  $('mark').disabled=!changed(f)
  render()
 }catch(e){if(id===loading)$('code').replaceChildren(msg(e.message))}
}
function tabBar(){
 $('tabs').replaceChildren()
 for(const f of tabs){
  const b=btn(baseName(f.path),()=>openFile(f),f===active?'active':'');b.title=f.path
  if(tabs.length===1){$('tabs').append(b);continue}
  const close=make('span','×')
  close.onclick=e=>{e.stopPropagation();if(tabs.length===1){main.classList.add('open');return}tabs=tabs.filter(t=>t!==f);if(f===active)openFile(tabs.at(-1));else tabBar()}
  b.append(close);$('tabs').append(b)
  if(f===active)b.scrollIntoView({block:'nearest',inline:'nearest'})
 }
}
function entry(f){
 const b=btn('',()=>openFile(f),active===f?'active':'');b.title=f.path
 b.append(make('small',reviewed.has(f.path)?'✓':f.path.endsWith('.rs')?'rs':'‹›'),make('span',view==='files'?baseName(f.path):f.path),make('b',f.status,f.status==='A'?'plus':f.status==='D'?'minus':'modified'))
 return b
}
function listFiles(){
 const root=$('tree');root.replaceChildren()
 const folders=new Map([['',root]])
 const files=source.filter(f=>(view!=='changes'||changed(f))&&f.path.toLowerCase().includes(filter.toLowerCase()))
 if(!files.length)root.append(msg('해당 파일이 없습니다.'))
 for(const f of files){
  let path='',parent=root
  if(view==='files')for(const part of f.path.split('/').slice(0,-1)){
   path+=part+'/'
   if(!folders.has(path)){const d=make('details');d.open=!!filter||!!active?.path.startsWith(path);d.append(make('summary',part));parent.append(d);folders.set(path,d)}
   parent=folders.get(path)
  }
  parent.append(entry(f))
 }
}
function select(items,value,onchange){
 const s=make('select')
 for(const [v,label] of items){const o=make('option',label);o.value=v;s.append(o)}
 s.value=value;s.onchange=()=>onchange(s.value);return s
}
function side(){
 const tree=$('tree'),ctrl=$('controls');tree.replaceChildren();ctrl.replaceChildren()
 $('heading').textContent={files:'탐색기',changes:'변경 파일',history:'커밋 이력',search:'파일 검색'}[view]
 all('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view))
 const total=source.filter(changed).length,progress=make('progress');progress.max=total||1;progress.value=reviewed.size
 $('progress').replaceChildren(make('span','검토 완료　'+reviewed.size+' / '+total),progress)
 $('mark').textContent=reviewed.has(active?.path)?'✓ 검토 취소':'검토 완료'
 if(repo){
  ctrl.append(select(branches.map(b=>[b.name,'⑂  '+b.name]),branch,v=>run(()=>remote(v))))
  const options=commits.map(c=>[c.sha,short(c.sha)+' '+c.commit.message.split('\n')[0]])
  if(view==='history'||view==='changes'){
   const last=safeStore('last:'+repo+':'+branch)
   const choices=options.filter(x=>x[0]!==head).concat(branches.filter(b=>b.commit.sha!==head).map(b=>[b.commit.sha,'⑂ '+b.name]))
   if(last&&last!==head&&(repo!==mirror||commits.some(c=>c.sha===last)))choices.unshift([last,'최근 검토 · '+short(last)])
   if(!choices.some(c=>c[0]===base))choices.unshift([base,base?short(base):'빈 트리'])
   ctrl.append('비교 기준',select(choices,base,v=>run(()=>remote(branch,head,v))))
  }
 }else ctrl.append('공개 배포본 · studio 폴더',make('br'),'11e76d8 이후 변경')
 if(view==='history'){
  if(!repo){tree.append(msg('GitHub에 연결하면 최근 커밋 40개를 탐색할 수 있습니다.'),btn('공개 이력 열기',()=>connect(false)));return}
  for(const c of commits){const b=btn('',()=>run(()=>remote(branch,c.sha)),c.sha===head?'active commit':'commit')
   b.append(make('small',short(c.sha)+' · '+c.commit.author.date.slice(0,10)),make('span',c.commit.message.split('\n')[0]));tree.append(b)}
  return
 }
 const input=make('input');input.placeholder='경로 또는 파일명 검색';input.value=filter;input.oninput=()=>{filter=input.value;listFiles()};ctrl.append(input)
 listFiles()
}
function highlight(cell,source){
 const re=/(\/\/.*|"(?:[^"\\]|\\.)*"|'[^'\n]{0,120}'|\b(?:fn|pub|mod|use|let|return|for|of|match|if|else|async|await|const|struct|impl|enum|unsafe|mut|import|export|from|function|class|new|true|false|try|catch|throw|while|in|type|interface|self|null)\b|\b[0-9]+\b|\b\w+(?=\())/g
 const text=source.replace(/\r?\n$/,'')
 if(text.length>1000){cell.append(text);return}
 let i=0
 for(const m of text.matchAll(re)){
  const v=m[0];cell.append(text.slice(i,m.index),make('span',v,v.startsWith('//')?'comment':/^['"]/.test(v)?'str':/^\d/.test(v)?'num':text[m.index+v.length]==='('?'fn':'kw'))
  i=m.index+v.length
 }
 cell.append(text.slice(i))
}
function render(){
 $('compact').disabled=!changed(active)||mode==='full'
 const f=active,x=lines(f.before||''),y=lines(f.after||''),code=$('code'),split=mode==='split'
 code.replaceChildren();$('versions').replaceChildren()
 $('summary').replaceChildren(make('b','+'+rows.filter(r=>r.op==='+').length,'plus'),'　',make('b','−'+rows.filter(r=>r.op==='-').length,'minus'))
 all('[data-mode]').forEach(b=>b.classList.toggle('active',mode===b.dataset.mode))
 const panes=[]
 const pairs=split?paired(rows):rows.map(r=>[r])
 for(let j=0;j<(split?2:1);j++){
  const pane=make('div','','pane'),body=make('div','','rows')
  $('versions').append(make('span',split?(j?'B　변경 후 · '+short(head):'A　이전 · '+(short(base)||'∅')):mode==='inline'?'DIFF　/　'+baseName(f.path):f.status==='D'?'삭제 전 파일':'현재 파일'))
  let skip=false
  for(const [idx,pair] of pairs.entries()){
   if(compact&&mode!=='full'&&pair[0]?.op===' '&&!pairs.slice(Math.max(0,idx-3),idx+4).some(d=>d[0]?.op!==' ')){
    if(!skip)body.append(make('div','   ···','line blank'))
    skip=true;continue
   }
   skip=false
   const r=pair[j],full=mode==='full'
   if(full&&r&&(f.status==='D'?!r.a:!r.b))continue
   const op=full?' ':r?.op
   const cell=make('div','','line '+(!r?'blank':op==='+'?'add':op==='-'?'del':''))
   if(r){
    const old=split?j===0:r.op==='-'
    const index=old?r.a:r.b
    cell.append(make('i',index+' '+op))
    cell.dataset.line=index;cell.dataset.side=old?'old':'new'
    highlight(cell,(old?x:y)[index-1])
   }
   body.append(cell)
  }
  pane.append(body);code.append(pane);panes.push(pane)
 }
 if(split)panes.forEach((p,i)=>p.onscroll=()=>{if(panes[1-i].scrollTop!==p.scrollTop)panes[1-i].scrollTop=p.scrollTop})
 const first=code.querySelector('.add,.del')
 if(first)panes.forEach(p=>p.scrollTop=Math.max(0,first.offsetTop-90))
 bottom()
}
function jump(idx,old=false){
 const hit=$('code').querySelector('[data-line="'+idx+'"][data-side="'+(old?'old':'new')+'"]')
 if(hit){all('.hit').forEach(h=>h.classList.remove('hit'));hit.classList.add('hit');hit.scrollIntoView({block:'center'})}
}
function bottom(){
 const box=$('panel');box.replaceChildren()
 all('[data-panel]').forEach(b=>b.classList.toggle('active',panel===b.dataset.panel))
 if(!active||active.after===undefined)return
 if(panel==='overview'){
  const pending=source.filter(f=>changed(f)&&!reviewed.has(f.path))
  box.append(make('b',repo?'GitHub · '+repo:'공개 코드 · Sori Lab 프론트엔드'),make('br'),repo?'현재 탭에서 읽기 전용으로 연결했습니다.':'DAW 비공개 코드는 상단 저장소 메뉴에서 연결하세요.',make('br'))
  if(pending.length)box.append(btn('다음 미검토 파일 →',()=>openFile(pending.find(f=>f!==active)||pending[0])))
  else box.append('검토할 변경이 남아 있지 않습니다.')
  box.append(btn('첫 변경으로 이동',()=>{if(mode==='full'){mode='inline';render()}$('code').querySelector('.add,.del')?.scrollIntoView({block:'center'})}))
 }else if(panel==='risks'){
  const a=lines(active.before||''),b=lines(active.after||'')
  for(const r of rows){
   if(r.op===' ')continue
   const t=r.b?b[r.b-1]:a[r.a-1]
   let kind=r.op==='-'?(/test|assert|expect/i.test(t)?'테스트 삭제 후보':''):/\bunsafe\b/.test(t)?'unsafe':/\.unwrap\(/.test(t)?'unwrap':/^\s*\/\//.test(t)?'주석':/Cargo.toml$/.test(active.path)?'설정 변경':''
   if(kind)box.append(btn(kind+' · L'+(r.b||r.a),()=>{if(mode==='full'){mode='inline';render()}jump(r.b||r.a,!r.b)}))
  }
  if(!box.childElementCount)box.textContent='현재 파일의 변경 줄에서 지정된 패턴을 찾지 못했습니다.'
  box.append(make('div','문자열 기반 후보입니다. 실제 영향은 코드에서 확인하세요.'))
 }else{
  const input=make('input');input.placeholder='열린 파일의 표시된 줄에서 찾기'
  const info=make('span');let i=0
  const find=()=>{const hits=[...all('.line')].filter(c=>input.value&&c.textContent.toLowerCase().includes(input.value.toLowerCase()))
   const hit=hits[i%hits.length];info.textContent=hits.length+'건';all('.hit').forEach(h=>h.classList.remove('hit'))
   if(hit){hit.classList.add('hit');hit.scrollIntoView({block:'center'});i++}}
  input.oninput=()=>{i=0;find()};input.onkeydown=e=>{if(e.key==='Enter')find()};box.append(input,btn('다음',find),info)
 }
}
$('mark').onclick=()=>{
 if(!active||!changed(active))return
 if(reviewed.has(active.path))reviewed.delete(active.path);else reviewed.add(active.path)
 safeStore(key(),JSON.stringify([...reviewed]))
 if(repo&&source.every(f=>!changed(f)||reviewed.has(f.path)))safeStore('last:'+repo+':'+branch,head)
 side();bottom()
}
all('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;filter='';side();if(view==='search')$('controls').querySelector('input').focus()})
$('compact').onclick=()=>{compact=!compact;$('compact').classList.toggle('active',compact);if(mode==='full')mode='inline';if(active&&active.after!==undefined)render()}
all('[data-mode]').forEach(b=>b.onclick=()=>{if(active&&active.after!==undefined){mode=b.dataset.mode;render()}})
all('[data-panel]').forEach(b=>b.onclick=()=>{panel=b.dataset.panel;$('panel').hidden=false;bottom();$('panel').querySelector('input')?.focus()})
$('toggle').onclick=()=>{$('panel').hidden=!$('panel').hidden}
$('menu').onclick=()=>main.classList.toggle('open')
$('repo').onclick=()=>{$('error').textContent='';$('connect').showModal()}
$('close').onclick=()=>$('connect').close()
$('connect').onclose=()=>{$('pat').value=''}
$('local').onclick=()=>{$('connect').close();run(local)}
$('disconnect').onclick=()=>location.reload()
$('reload').onclick=()=>run(()=>repo?remote(branch):local())
function connect(priv){
 const id=priv?$('owner').value.trim():'Strangekim/jabdonsani'
 const key=priv?$('pat').value.trim():''
 if(!/^[\w-]+\/[\w.-]+$/.test(id)||priv&&!key.startsWith('github_pat_')){$('error').textContent='저장소와 Fine-grained token을 확인하세요.';return}
 $('pat').value='';$('connect').close()
 sessionMarks.clear();repo=id;token=key;$('repo').textContent='저장소 연결'
 run(()=>remote())
}
$('private').onclick=()=>connect(true)
$('public').onclick=()=>connect(false)
document.addEventListener('keydown',e=>{
 if($('connect').open||!(e.metaKey||e.ctrlKey))return
 if(e.key==='p'){e.preventDefault();main.classList.add('open');document.querySelector('[data-view=search]').click()}
 if(e.key==='f'){e.preventDefault();document.querySelector('[data-panel=find]').click()}
})
window.addEventListener('pagehide',()=>{if(token){reset();token='';repo='';$('owner').value=''}})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

const mirror='Sori',stages={watching:'변경 감시',running:'실행 중',tool:'도구 사용',editing:'파일 편집',complete:'완료',failed:'실패',stopped:'종료'}
async function lab(url){
 const r=await fetch('/api/'+url,{cache:'no-store'})
 if(r.status===401){location.replace('/login');throw Error('세션 만료')}
 if(!r.ok)throw Error('조회 실패 · '+r.status)
 return r.json()
}
async function sync(end='',start=''){
 reset();const gen=generation
 repo=mirror;token='';branch='main'
 $('repo').textContent='Sori · main ▾'
 const list=await lab('sori/history')
 if(gen!==generation)return
 if(!list.length){
  $('state').textContent='Sori · 동기화 대기'
  $('code').replaceChildren(msg('main의 첫 동기화를 기다리고 있습니다. 새로고침 버튼으로 다시 조회하세요.'))
  return
 }
 const history=list.filter((v,i)=>list.findIndex(x=>x.sha===v.sha)===i)
 const index=Math.max(0,history.findIndex(v=>v.sha===end))
 const now=history[index],prev=start?history.find(v=>v.sha===start):history[index+1]
 const [a,b]=await Promise.all([prev?lab('sori/version/'+prev.run):null,lab('sori/version/'+now.run)])
 if(gen!==generation)return
 commits=history.map(c=>({sha:c.sha,commit:{message:c.message,author:{date:c.created}}}))
 branches=[{name:'main',commit:{sha:history[0].sha}}];head=now.sha;base=prev?.sha||''
 const old=new Map((a?.files||[]).map(f=>[f.path,f.text])),next=new Map(b.files.map(f=>[f.path,f.text]))
 source=[...new Set([...next.keys(),...old.keys()])].map(path=>{
  const f={path,before:old.get(path)??null,after:next.get(path)??null}
  f.status=status(f);return f
 })
 ready()
 $('state').textContent='Sori · main / 동기화 '+source.length+'개 · '+new Date(now.created).toLocaleString('ko-KR')+(b.skipped?' · 제한 초과 '+b.skipped+'개':'')
}
$('exit').onclick=logout
$('synced').onclick=()=>{$('connect').close();run(()=>sync())}
$('live').onclick=()=>{$('tracking').showModal();poll()}
$('dismiss').onclick=()=>$('tracking').close()
let busy=false
async function poll(){
 if(busy||document.hidden)return
 busy=true
 try{
  const agents=await lab('lab/agents')
  let live=0
  $('activity').replaceChildren()
  for(const {payload:p,age,last_seen} of agents){
   const finished=['complete','failed','stopped'].includes(p.stage)
   const stale=!finished&&age>20
   if(!finished&&!stale)live++
   const card=make('article')
   card.append(make('b',p.task),make('div',p.machine+' · '+(stale?'신호 끊김':stages[p.stage]),stale?'modified':finished?'':'plus'),make('p',p.branch+' · '+short(p.sha)+' · '+p.steps+'개 항목 완료 · '+new Date(last_seen).toLocaleString('ko-KR')))
   if(p.files.length)card.append(make('pre',p.files.join('\n')))
   $('activity').append(card)
  }
  $('live').textContent='작업 추적 · '+live
  $('live').classList.toggle('active',live>0)
  $('last').textContent='5초 간격 · '+new Date().toLocaleTimeString('ko-KR')+' 조회'
  if(!agents.length)$('activity').append(msg('연결된 작업이 없습니다. 아래 안내에 따라 로컬 보고기를 실행하세요.'))
 }catch{$('last').textContent='상태를 가져올 수 없습니다.';$('live').textContent='작업 추적 · ?'}
 finally{busy=false}
}
setInterval(poll,5000);poll()
run(()=>sync())
