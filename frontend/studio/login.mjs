for(const form of document.forms)form.onsubmit=async e=>{
 e.preventDefault()
 const button=form.querySelector('button'),error=document.getElementById('error')
 button.disabled=true;error.textContent=''
 try{
  const r=await fetch('/api/auth/'+form.id,{method:'POST',headers:{'Content-Type':'application/json','X-DAW-Lab':'1'},body:JSON.stringify(Object.fromEntries(new FormData(form))),redirect:'error'})
  if(!r.ok)throw Error(r.status===429?'요청이 많습니다. 1분 후 다시 시도하세요.':'로그인에 실패했습니다. 초기 예시 비밀번호는 사용할 수 없습니다.')
  const me=await (await fetch('/api/auth/me',{cache:'no-store'})).json()
  if(!me.data?.authenticated)throw Error('세션을 확인할 수 없습니다. HTTPS 연결과 쿠키를 확인하세요.')
  location.replace(new URLSearchParams(location.search).get('next')==='lab'?'/lab'+location.hash:'/')
 }catch(e){error.textContent=e.message}finally{button.disabled=false;form.reset()}
}
