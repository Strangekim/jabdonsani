const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('sori-session'):null
function lock(){
 document.body.replaceChildren()
 location.replace('/login')
}
if(channel)channel.onmessage=e=>{if(e.data==='logout')lock()}
export async function logout(){
 const r=await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json','X-DAW-Lab':'1'},body:'{}'})
 if(r.ok||r.status===401){channel?.postMessage('logout');lock()}else alert('로그아웃하지 못했습니다. 다시 시도하세요.')
}
async function check(){
 try{if(!(await (await fetch('/api/auth/me',{cache:'no-store'})).json()).data?.authenticated)lock()}catch{}
}
setInterval(check,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('pagehide',()=>{document.body.style.visibility='hidden'})
