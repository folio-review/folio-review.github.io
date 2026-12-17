// The public endpoints are the only environment configuration in the site.
const folioRequest=(()=>{
  const api='https://ep-late-resonance-bikl4as6.apirest.c-5.ap-southeast-1.aws.neon.tech/neondb/rest/v1',auth='https://ep-late-resonance-bikl4as6.neonauth.c-5.ap-southeast-1.aws.neon.tech/neondb/auth'
  let session
  async function guest(){
    const res=await fetch(auth+'/token/anonymous',{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
    if(!res.ok)throw Error('Unable to start a private session.')
    const {token}=await res.json()
    if(!token)throw Error('Empty session.')
    return token
  }
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('')
  async function rpc(p,opts,retry=true){
    const current=session??=guest()
    let jwt
    try{jwt=await current}catch(e){if(session===current)session=null;throw e}
    const res=await fetch(api+'/rpc/folio',{method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
      referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',credentials:'omit',body:JSON.stringify({p}),keepalive:!!opts.keepalive,
      signal:opts.signal||AbortSignal.timeout(18000)})
    if(res.status===401&&retry){if(session===current)session=null;return rpc(p,opts,false)}
    if(!res.ok)return Response.json({error:'Service unavailable.'},{status:res.status})
    const [status,result]=await res.json()
    return status===204?new Response(null,{status}):Response.json(result,{status})
  }
  return async (path,opts={})=>{
    const u=new URL(path,location.href),m=opts.method||'GET'
    if(!['/bank','/vault','/feedback'].includes(u.pathname))return fetch(path,opts)
    const headers=new Headers(opts.headers),token=headers.get('Authorization')?.replace(/^Bearer /,'')
    const p={}
    if(u.pathname==='/vault'){
      p.op='vault';p.token=token;p.method=m
      if(headers.has('X-Folio-Editor'))p.owner=await digest(headers.get('X-Folio-Editor'))
    }else{
      if(token?.startsWith('device.'))p.device=await digest(token)
      else if(token)p.editor=await digest(token)
      if(u.pathname==='/feedback')p.op=m==='POST'?'submit':'feedback'
      else if(m==='PUT')p.op='save'
      else if(m==='POST'&&u.searchParams.has('login')){
        p.op='login'
        if(headers.has('X-Folio-Device'))p.device=await digest(headers.get('X-Folio-Device'))
      }
      else if(m==='POST'&&u.searchParams.has('logout'))p.op='logout'
      else if(m==='POST')p.op='activity'
      else p.op=['prior','history','usage','invite','editor'].find(k=>u.searchParams.has(k))||'public'
      if(p.op==='prior')p.prior=u.searchParams.get('prior')
    }
    if(opts.body)p.body=p.op==='submit'?Object.fromEntries(new URLSearchParams(opts.body)):JSON.parse(opts.body)
    return rpc(p,opts)
  }
})()
