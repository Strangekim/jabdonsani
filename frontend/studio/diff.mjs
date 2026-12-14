export const lines=text=>text===''?[]:text.match(/[^\n]*\n|[^\n]+$/g)
export function diff(before,after){
 const x=lines(before),y=lines(after),out=[]
 let i=0,j=0,m=x.length,n=y.length
 const emit=op=>out.push({op,a:op==='+'?null:++i,b:op==='-'?null:++j})
 while(i<m&&j<n&&x[i]===y[j])emit(' ')
 while(m>i&&n>j&&x[m-1]===y[n-1]){m--;n--}
 const s=i,t=j,w=n-t+1
 if((m-s+1)*w>6000000)throw Error('비교 범위가 너무 큽니다. GitHub 원본에서 확인하세요.')
 const l=new Uint32Array((m-s+1)*w)
 for(let a=m-1;a>=s;a--)for(let b=n-1;b>=t;b--){
  const k=(a-s)*w+b-t
  l[k]=x[a]===y[b]?1+l[k+w+1]:Math.max(l[k+w],l[k+1])
 }
 while(i<m||j<n){
  const k=(i-s)*w+j-t
  if(i<m&&j<n&&x[i]===y[j])emit(' ')
  else if(j===n||i<m&&l[k+w]>=l[k+1])emit('-')
  else emit('+')
 }
 while(i<x.length)emit(' ')
 return out
}
export function paired(rows){
 const out=[]
 let left=[],right=[]
 function flush(){
  for(let k=0;k<Math.max(left.length,right.length);k++)out.push([left[k],right[k]])
  left=[];right=[]
 }
 for(const row of rows){
  if(row.op===' '){flush();out.push([row,row])}
  else if(row.op==='-')left.push(row)
  else right.push(row)
 }
 flush()
 return out
}
