export function fixture(){
 const rate=48000, a=new Float32Array(rate*6), b=a.slice()
 for(let i=0;i<a.length;i++){
  const t=i/rate, s=t%0.5, f=[220,330,440,277,330,493,440,370,277,246,220,165][Math.floor(t*2)]
  const w=2*Math.PI*f*s
  a[i]=.26*(1-Math.exp(-145*s))*Math.exp(-6*s)*(Math.sin(w)+.45*Math.sin(2*w)+.21*Math.sin(3*w))
  b[i]=t>=2&&t<3?a[i]*.5:a[i]
 }
 return {rate,a:[a],b:[b]}
}
export function analyze({a,b,rate}){
 if(!a.length||a.length!==b.length||!a[0].length||[...a,...b].some(c=>c.length!==a[0].length))throw Error('채널 수와 길이가 일치해야 합니다.')
 const n=a[0].length
 let first=n,last=-1,peak=0,count=0,power=0
 const diff=a.map((c,k)=>c.map((v,i)=>{
  const d=b[k][i]-v
  if(!Number.isFinite(d))throw Error('유효하지 않은 샘플입니다.')
  if(d!==0){first=Math.min(first,i);last=Math.max(last,i);count++;peak=Math.max(peak,Math.abs(d));power+=d*d}
  return d
 }))
 return {first,last,peak,count,diff,n,rms:Math.sqrt(power/n/a.length),duration:n/rate}
}
export function wav(ch,rate){
 const n=ch[0].length,k=ch.length,buf=new ArrayBuffer(44+4*k*n),v=new DataView(buf)
 for(const [i,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let j=0;j<s.length;j++)v.setUint8(i+j,s.charCodeAt(j))
 for(const [i,x] of [[4,buf.byteLength-8],[16,16],[24,rate],[28,rate*k*4],[40,buf.byteLength-44]])v.setUint32(i,x,true)
 for(const [i,x] of [[20,3],[22,k],[32,k*4],[34,32]])v.setUint16(i,x,true)
 for(let i=0;i<n;i++)for(let j=0;j<k;j++)v.setFloat32(44+4*(i*k+j),ch[j][i],true)
 return buf
}
export function read(buf){
 const v=new DataView(buf),s=i=>String.fromCharCode(...new Uint8Array(buf,i,4))
 if(s(0)!=='RIFF'||s(8)!=='WAVE')throw Error('RIFF WAV 파일이 필요합니다.')
 let kind,k,rate,bits,p,len
 for(let i=12;i+8<=buf.byteLength;){
  const size=v.getUint32(i+4,true),o=i+8
  if(o+size>buf.byteLength)throw Error('파일이 잘렸습니다.')
  if(s(i)==='fmt '&&size>=16){kind=v.getUint16(o,true);k=v.getUint16(o+2,true);rate=v.getUint32(o+4,true);bits=v.getUint16(o+14,true)}
  if(s(i)==='data'){p=o;len=size}
  i=o+size+(size%2)
 }
 if(!p||!len||![1,2].includes(k)||rate<8000||rate>192000||!(kind===1&&[16,24,32].includes(bits)||kind===3&&bits===32))throw Error('모노·스테레오 PCM 16/24/32 또는 float32 WAV만 지원합니다.')
 const n=len/(bits/8*k)
 if(!Number.isInteger(n)||n*k>6000000)throw Error('최대 600만 샘플까지 비교할 수 있습니다.')
 const ch=Array.from({length:k},()=>new Float64Array(n))
 for(let i=0;i<n;i++)for(let j=0;j<k;j++,p+=bits/8){
  const x=kind===3?v.getFloat32(p,true):bits===16?v.getInt16(p,true)/32768:bits===24?((v.getInt8(p+2)<<16)|v.getUint16(p,true))/8388608:v.getInt32(p,true)/2147483648
  if(!Number.isFinite(x)||Math.abs(x)>16)throw Error('오디오 값이 범위를 벗어났습니다.')
  ch[j][i]=x
 }
 return {rate,ch}
}
