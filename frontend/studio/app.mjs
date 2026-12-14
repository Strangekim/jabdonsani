import {fixture,analyze,wav,read} from './audio.mjs'
const $=id=>document.getElementById(id), el=(tag,str)=>{let n=document.createElement(tag);n.textContent=str;return n}
const row=(target,k,v)=>{let r=el('div','');r.className='row';r.append(el('span',k),el('b',v));target.append(r);return r}
let timer
function notice(msg){clearTimeout(timer);$('toast').textContent=msg;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4000)}
const db=x=>x?(20*Math.log10(x)).toFixed(2)+' dBFS':'−∞ dBFS'
let data,r,signals,mode=0,ctx,src,start=0,pos=0,loop=false,url
function stop(){if(src){pos=position();src.onended=null;src.stop();src=null}$('play').textContent='▶ 재생'}
function position(){if(!src)return pos;const t=ctx.currentTime-start;return loop&&t>=end()?begin()+(t-begin())%(end()-begin()):Math.min(r.duration,t)}
const begin=()=>Math.max(0,r.first/data.rate-.08),end=()=>Math.min(r.duration,(r.last+1)/data.rate+.08)
function play(){
 ctx??=new AudioContext();ctx.resume()
 if(pos>=r.duration)pos=0
 if(loop&&(pos<begin()||pos>=end()))pos=begin()
 const ch=signals[mode],b=ctx.createBuffer(ch.length,r.n,data.rate)
 ch.forEach((v,i)=>b.copyToChannel(Float32Array.from(v),i))
 src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination)
 src.loop=loop;if(loop){src.loopStart=begin();src.loopEnd=end()}
 src.onended=()=>{src=null;pos=0;$('play').textContent='▶ 재생'}
 start=ctx.currentTime-pos;src.start(0,pos);$('play').textContent='Ⅱ 정지'
}
function draw(){
 const c=$('signal').getContext('2d'),w=1600
 c.clearRect(0,0,w,420)
 for(let i=0;i<w;i+=80){c.fillStyle='#17232c';c.fillRect(i,0,1,420)}
 if(r.count){c.fillStyle='#ffb65012';c.fillRect(w*r.first/r.n,0,w*(r.last-r.first+1)/r.n,420)}
 signals.forEach((channels,j)=>{
  c.fillStyle=['#63e1c2','#82acff','#ffb778'][j];c.globalAlpha=j===mode?1:.62
  const y=70+140*j;c.font='bold 26px monospace';c.fillText(['A','B','Δ'][j],10,y-28)
  for(let x=0;x<w;x++){let m=0;for(let i=Math.floor(x*r.n/w);i<Math.ceil((x+1)*r.n/w)&&i<r.n;i++)for(let ch of channels)m=Math.max(m,Math.abs(ch[i]))
   const h=Math.min(66,m*180);c.fillRect(x,y-h,1,1+2*h)}
 });c.globalAlpha=1
}
function select(i){let running=!!src;stop();mode=i;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',+b.dataset.mode===i));draw();if(running)play()}
function load(d,demo){
 const result=analyze(d);stop();data=d;r=result;pos=0;loop=false;signals=[d.a,d.b,r.diff]
 $('loop').disabled=!r.count;$('loop').classList.remove('active')
 $('source').textContent=demo?'합성 예제 · 두 번째 구간 감쇠':'내 파일 · 로컬 분석'
 $('format').textContent=d.rate+' Hz / '+d.a.length+' CH'
 $('result').textContent=r.count?'출력 차이 검출':'완전 일치'
 $('result').className=r.count?'warn':'good'
 $('range').textContent=r.count?'첫 차이부터 마지막 차이까지 '+(r.first/d.rate).toFixed(3)+' – '+((r.last+1)/d.rate).toFixed(3)+'초':'모든 채널의 차분이 0입니다.'
 $('stats').replaceChildren()
 for(const [k,v] of [['변경 샘플',r.count.toLocaleString()],['전체 샘플',(r.n*d.a.length).toLocaleString()],['차분 피크',db(r.peak)],['차분 RMS',db(r.rms)],['첫 변경 프레임',r.count?r.first.toLocaleString():'—']])row($('stats'),k,v)
 $('duration').textContent=r.duration.toFixed(3)+' s'
 $('hint').textContent='Δ = B − A　·　32-bit float'
 if(url)URL.revokeObjectURL(url)
 $('download').href=url=URL.createObjectURL(new Blob([wav(r.diff,d.rate)],{type:'audio/wav'}));$('download').download='difference.wav'
 select(0)
}
$('export').onclick=()=>{const {diff,...stats}=r;const a=el('a','');a.download='null-test.json';a.href=URL.createObjectURL(new Blob([JSON.stringify({rate:data.rate,channels:data.a.length,...stats},null,2)]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
$('play').onclick=()=>src?stop():play()
$('seek').oninput=e=>{const running=!!src;stop();pos=r.duration*e.target.value/10000;if(running)play()}
$('loop').onclick=()=>{const running=!!src;stop();loop=!loop;$('loop').classList.toggle('active',loop);if(loop)pos=begin();if(running)play()}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>select(+b.dataset.mode))
function frame(){const t=position();$('clock').textContent=t.toFixed(3)+' s';$('cursor').style.left=t/r.duration*100+'%';$('seek').value=t/r.duration*10000;requestAnimationFrame(frame)}
$('reset').onclick=()=>{$('fileA').value=$('fileB').value='';$('aName').textContent='기준 음원 선택';$('bName').textContent='변경 음원 선택';load(fixture(),true)}
$('reset').click();frame()
for(const side of ['A','B']){
 $('file'+side).onchange=async()=>{
  try{
   const a=$('fileA').files[0],b=$('fileB').files[0]
   if(!a||!b){notice('비교할 WAV를 하나 더 선택하세요.');return}
   if(Math.max(a.size,b.size)>26000000)throw Error('파일당 최대 26 MB입니다.')
   const x=read(await a.arrayBuffer()),y=read(await b.arrayBuffer())
   if(x.rate!==y.rate)throw Error('샘플레이트가 일치해야 합니다.')
   load({a:x.ch,b:y.ch,rate:x.rate},false);$('aName').textContent=a.name;$('bName').textContent=b.name
  }catch(e){notice(e.message+' 기존 분석을 유지합니다.')}
 }
 $('img'+side).onchange=async()=>{
  const f=$('img'+side).files[0];if(!f)return
  const img=$(side==='A'?'left':'right');$('pictures').hidden=true
  if(img.src)URL.revokeObjectURL(img.src)
  img.src=URL.createObjectURL(f);$('imgName'+side).textContent=f.name
  try{await img.decode()}catch{return notice('이미지를 읽을 수 없습니다.')}
  const a=$('left'),b=$('right')
  if(a.naturalWidth&&b.naturalWidth){
   if(a.naturalWidth!==b.naturalWidth||a.naturalHeight!==b.naturalHeight){$('imageInfo').textContent='해상도가 서로 다릅니다.';return}
   $('pictures').hidden=false;$('imageInfo').textContent=a.naturalWidth+' × '+a.naturalHeight+' px'
  }
 }
}
$('split').oninput=e=>$('left').style.clipPath='inset(0 '+(100-e.target.value)+'% 0 0)'
async function api(path,body){
 const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'X-DAW-Lab':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'})
 if(!res.ok)throw Error(res.status===401?'로그인이 필요합니다.':'요청 실패 · '+res.status)
 return res.json()
}
let admin=false,historyRows=[]
const time=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})
const status={pending:'검토 대기',approved:'승인',rejected:'반려'}
async function detail(id){
 const d=await api('lab/runs/'+id),p=d.payload,node=$('detail')
 node.hidden=false;node.replaceChildren(el('h2','#'+id+' · '+p.branch),el('pre',p.sha))
 const prev=historyRows.find(x=>Number(x.id)<Number(id)&&x.payload.machine===p.machine&&x.payload.platform===p.platform&&x.verdict==='approved')
 if(prev)node.append(el('p','동일 장비의 승인 기록 #'+prev.id+' 대비 변화 · 측정 조건이 같은지 확인하세요.'))
 for(let [k,v] of Object.entries(p.metrics||{})){
  const old=prev?.payload.metrics?.[k]
  row(node,k,typeof old==='number'?old+' → '+v+' ('+(v-old>0?'+':'')+Number((v-old).toPrecision(5))+')':v)
 }
 node.append(el('h3','변경 파일'),el('pre',p.diff),el('h3','테스트 로그'),el('pre',p.log))
 const field=el('textarea',d.note);field.placeholder='검토 의견';field.maxLength=1000;node.append(field)
 for(let [key,value] of Object.entries(status)){
  const b=el('button',value);node.append(b);b.onclick=async()=>{try{await api('lab/runs/'+id,{verdict:key,note:field.value});await route();notice('검토 상태 저장 완료')}catch(e){notice(e.message)}}
 }
 node.scrollIntoView({behavior:'smooth'})
}
async function route(){
 const page=['runs','workers','deploy','visual'].includes(location.hash.slice(1))?location.hash.slice(1):'audio'
 if(page!=='audio')stop();$('key').textContent='';$('key').hidden=true
 document.querySelectorAll('section').forEach(s=>s.hidden=s.id!==page)
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page))
 window.scrollTo(0,0)
 $('detail').hidden=true;$('setup').hidden=true
 if(page==='deploy'){
  const list=$('actions');list.textContent='조회 중…'
  try{let items=await api('lab/deployments');list.replaceChildren();for(const d of items){
   const link=el('a','#'+d.num+' · '+d.sha.slice(0,7)+' ↗');link.href='https://github.com/Strangekim/jabdonsani/actions/runs/'+d.id
   row(list,time(d.time),d.state).prepend(link)
  }}catch{list.textContent='실시간 기록을 가져오지 못했습니다. GitHub Actions에서 확인하세요.'}
 }
 if(page!=='workers'&&page!=='runs')return
 const box=$(page==='workers'?'nodes':'history');box.textContent='조회 중…'
 try{
  const {nodes,runs}=await api('lab/runs');historyRows=runs;box.replaceChildren()
  $('setup').hidden=false;admin=true;$('auth').textContent='로그아웃'
  if(page==='workers'){for(const n of nodes)row(box,n.machine+' · '+n.platform,time(n.seen));if(!nodes.length)box.append(el('p','첫 보고를 기다리고 있습니다.'));return}
  if(!runs.length)box.append(el('article','등록된 빌드가 없습니다. 테스트 장비 탭에서 첫 보고를 연결하세요.'))
  for(const d of runs){const p=d.payload;const b=el('button','#'+d.id+' · '+p.sha.slice(0,7)+' ↗');b.onclick=()=>detail(d.id).catch(e=>notice(e.message));row(box,p.machine+' · '+p.platform+' · '+time(d.created),(p.ok?'PASS':'FAIL')+' · '+d.payload.elapsed+' ms · '+status[d.verdict]).prepend(b)}
 }catch(e){box.replaceChildren(el('article',e.message+' 관리자만 열람할 수 있습니다.'))}
}
$('auth').onclick=async()=>{if(!admin)return $('login').showModal();await api('auth/logout',{});location.reload()}
$('close').onclick=()=>$('login').close()
$('form').onsubmit=async e=>{e.preventDefault();try{await api('auth/login',Object.fromEntries(new FormData(e.target)));location.hash='runs';location.reload()}catch{$('failure').textContent='관리자 계정 및 비밀번호를 확인하세요.'}}
for(let k of ['issue','revoke'])$(k).onclick=async()=>{
 if(!confirm('기존 전송 키가 모든 장비에서 만료됩니다. 계속할까요?'))return
 try{const d=await api('lab/'+(k==='issue'?'key':'revoke'),{});$('key').hidden=false;$('key').textContent=d.token||'폐기 완료'}catch(e){notice(e.message)}
}
api('auth/me').then(x=>{if(x.data?.authenticated||x.authenticated){admin=true;$('auth').textContent='로그아웃'}}).catch(()=>{})
window.onhashchange=route;route()
