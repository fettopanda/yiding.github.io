// Bind the private Cloudflare D1 database as ENQUIRIES. Serve static files via ASSETS.
export default {
 async fetch(request,env){
  const url = new URL(request.url)
  if (url.pathname !== '/api/enquiries') return env.ASSETS.fetch(request)
  const origin = request.headers.get('Origin')
  const headers = {'Cache-Control':'no-store', 'Vary':'Origin'}
  const result = status => Response.json({received:status===201},{status,headers})
  if (origin === 'https://yiding-se.github.io') {
   headers['Access-Control-Allow-Origin'] = origin
   if (request.method === 'OPTIONS') {
    return new Response(null,{status:204, headers:{
     ...headers, 'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'Content-Type'
    }})
   }
  }
  if (request.method !== 'POST') return result(405)
  if (origin !== url.origin && !headers['Access-Control-Allow-Origin']) return result(403)
  if (request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return result(415)
  if (+request.headers.get('Content-Length')>32000) return result(413)
  if(!env.ENQUIRIES) return result(503)
  let fields
  try {
   const reader=request.body.getReader(), data=new Uint8Array(32000)
   let length=0
   for (;;) {
    const {value,done}=await reader.read()
    if(done) break
    if(length+value.length>data.length) {await reader.cancel();return result(413)}
    data.set(value,length)
    length+=value.length
   }
   fields=JSON.parse(new TextDecoder().decode(data.subarray(0,length)))
  }catch{return result(400)}
  if(!fields || fields.company_url) return result(400)
  const {name,email,organisation='',message}=fields
  if([name,email,organisation,message].some(x=>typeof x!=='string')) return result(400)
  if(!name.trim() || name.length>100 || !message.trim() || message.length>4000 ||
    organisation.length>160 || email.length>254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return result(400)
  try {
   const saved=await env.ENQUIRIES.prepare('INSERT INTO enquiries (name,email,organisation,message) VALUES (?,?,?,?)')
    .bind(name.trim(),email.trim(),organisation.trim(),message.trim()).run()
   return result(saved.success?201:503)
  } catch {return result(503)}
 }
}
