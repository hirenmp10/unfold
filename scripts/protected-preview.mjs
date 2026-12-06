import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {createServer,request as httpRequest} from 'node:http'
import {connect} from 'node:net'

const app=new URL('http://localhost:3000')
const apiPort=process.env.UNFOLD_PREVIEW_API_PORT??'54321'
if(!['54321','55471'].includes(apiPort))throw new Error('Use the dedicated loopback preview API.')
const supabase=new URL('http://127.0.0.1:'+apiPort)
const preview=new URL(process.env.UNFOLD_PREVIEW_ORIGIN)
const accessCode=process.env.UNFOLD_PREVIEW_ACCESS_CODE
if (!accessCode?.match(/^[a-zA-Z0-9_-]{32,128}$/)||
    (preview.protocol!=='https:'&&preview.origin!=='http://localhost:3400')||
    preview.pathname!=='/'||preview.username||preview.password||preview.search||preview.hash) {
  throw new Error('Use a valid isolated preview origin and a generated access code.')
}

const cookie=preview.protocol==='https:'?'__Host-unfold-preview':'unfold-preview'
const session=createHmac('sha256',accessCode).update('unfold-preview-session').digest('base64url')
const same=(a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest())
const accessPath='/__preview-access'
const bridgePath='/__preview-browser.js'
const socketPath='/realtime/v1/websocket'
const codespacesRelay=preview.protocol==='https:'&&/^[a-z0-9-]+-3400\.app\.github\.dev$/.test(preview.hostname)
const privateHeaders={'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow','x-unfold-preview':'gateway'}
const allowedHost=req=>(req.headers['x-forwarded-host']??req.headers.host)===preview.host
const cookies=req=>(req.headers.cookie??'').split(';').map(part=>part.trim())
const isAuthorized=req=>same(cookies(req).find(part=>part.startsWith(cookie+'='))?.slice(cookie.length+1)??'',session)
const entryPage=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UNFOLD protected preview</title><main><h1>UNFOLD protected preview</h1><form action="${accessPath}" method="post"><label>Preview access code <input type="password" name="code" required></label><button>Continue</button></form></main></html>`
const bridge=`(() => {
  const Socket = globalThis.WebSocket;
  globalThis.WebSocket = class extends Socket {
    constructor(input, protocols) {
      const url = new URL(input, location.href);
      if (['localhost','127.0.0.1'].includes(url.hostname) && url.port === '${apiPort}' && url.pathname === '${socketPath}') {
        url.host = location.host;
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      }
      super(url, protocols);
    }
  };
})();`

function fromPreview(req) {
  const site=req.headers['sec-fetch-site']
  if(site==='cross-site'||site==='same-site')return false
  if(req.headers.origin===preview.origin)return true
  // Browser Fetch Metadata is forbidden to page scripts. Require an exact
  // same-origin signal if the Codespaces relay changes or omits Origin.
  return codespacesRelay&&site==='same-origin'
}

function denyOrigin(res) {
  return res.writeHead(403,{...privateHeaders,'x-unfold-preview-rejection':'origin','content-type':'text/plain; charset=utf-8'})
    .end('Open the preview in its own tab and submit from that page.')
}

async function authorize(req,res) {
  if(!fromPreview(req))return denyOrigin(res)
  let body=''
  for await (const chunk of req) {
    body+=chunk
    if(body.length>512)return res.writeHead(413,privateHeaders).end()
  }
  const supplied=new URLSearchParams(body).get('code')??''
  if(!same(supplied,accessCode))return res.writeHead(403,{...privateHeaders,
    'x-unfold-preview-rejection':'access-code','content-type':'text/plain'}).end('Invalid preview access code.')
  return res.writeHead(303,{
    ...privateHeaders,location:'/login',
    'set-cookie':`${cookie}=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=14400`+(preview.protocol==='https:'?'; Secure':''),
  }).end()
}

const server=createServer((req,res)=>{
  if(!allowedHost(req)||!req.url?.startsWith('/')||req.url.startsWith('//'))return res.writeHead(404,privateHeaders).end()
  const path=new URL(req.url,preview).pathname
  if(path===accessPath&&req.method==='GET')return res.writeHead(200,{...privateHeaders,
    'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'",
  }).end(entryPage)
  if(path===accessPath&&req.method==='POST'){
    void authorize(req,res).catch(()=>{if(!res.headersSent)res.writeHead(400,privateHeaders);res.end()})
    return
  }
  if(!isAuthorized(req)){
    if(req.method==='GET'&&req.headers.accept?.includes('text/html'))return res.writeHead(303,{...privateHeaders,location:accessPath}).end()
    return res.writeHead(401,privateHeaders).end()
  }
  if(/^\/(realtime|auth|rest|storage)\//.test(path))return res.writeHead(404,privateHeaders).end()
  const write=!['GET','HEAD'].includes(req.method)
  if(write&&!fromPreview(req))return denyOrigin(res)
  if(path===bridgePath)return res.writeHead(200,{...privateHeaders,'content-type':'text/javascript'}).end(bridge)

  const headers={...req.headers,host:app.host,'accept-encoding':'identity',
    cookie:cookies(req).filter(part=>!part.startsWith(cookie+'=')).join('; ')}
  for(const key of Object.keys(headers))if(key.startsWith('x-forwarded-'))delete headers[key]
  delete headers['x-github-token']
  if(write||headers.origin===preview.origin)headers.origin=app.origin
  const upstream=httpRequest(app.origin+req.url,{method:req.method,headers},incoming=>{
    const output={...incoming.headers,...privateHeaders,'x-unfold-preview-upstream':'application'}
    if(output.location?.startsWith(app.origin+'/'))output.location=preview.origin+output.location.slice(app.origin.length)
    if(output['set-cookie']&&preview.protocol==='https:'){
      output['set-cookie']=output['set-cookie'].map(value=>/;\s*Secure/i.test(value)?value:value+'; Secure')
    }
    const policy=output['content-security-policy']
    if(typeof policy==='string'){
      const ws=(preview.protocol==='https:'?'wss:':'ws:')+'//'+preview.host
      output['content-security-policy']=policy.replace(/connect-src [^;]+/,value=>value+' '+ws)
    }
    if(req.method==='GET'&&output['content-type']?.startsWith('text/html')){
      const chunks=[]
      incoming.on('data',chunk=>chunks.push(chunk))
      incoming.on('end',()=>{
        const html=Buffer.concat(chunks).toString().replace(/<head([^>]*)>/i,head=>head+`<script src="${bridgePath}"></script>`)
        delete output['content-length']
        delete output.etag
        res.writeHead(incoming.statusCode,output).end(html)
      })
    } else {
      res.writeHead(incoming.statusCode,output)
      incoming.pipe(res)
    }
  })
  upstream.setTimeout(30000,()=>upstream.destroy())
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{...privateHeaders,'x-unfold-preview-rejection':'app-connection'});res.end()})
  req.pipe(upstream)
})

server.on('upgrade',(req,socket,head)=>{
  const probe=/[?&]preview_probe=([a-f0-9]{12})(?:&|$)/.exec(req.url??'')?.[1]
  const report=(event)=>{if(probe)console.log('preview-ws '+probe+' '+event)}
  const reject=(status,reason)=>{
    report('rejected '+reason)
    socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\nContent-Length: 0\r\nCache-Control: private, no-store\r\n'+
      'X-Unfold-Preview: gateway\r\nX-Unfold-Preview-Rejection: '+reason+'\r\n\r\n')
  }
  if(!allowedHost(req)||!req.url?.startsWith(socketPath+'?')||
     req.headers.upgrade?.toLowerCase()!=='websocket')return reject('404 Not Found','endpoint')
  if(!isAuthorized(req))return reject('401 Unauthorized','authorization')
  if(!fromPreview(req))return reject('403 Forbidden','origin')
  report('upgrade received')
  const upstream=connect(Number(supabase.port),supabase.hostname,()=>{
    report('connected to loopback')
    const headers={host:supabase.host,origin:app.origin,connection:'Upgrade',upgrade:'websocket'}
    for(const key of ['sec-websocket-key','sec-websocket-version','sec-websocket-protocol','sec-websocket-extensions']){
      if(req.headers[key])headers[key]=req.headers[key]
    }
    const target=new URL(req.url,supabase)
    target.searchParams.delete('preview_probe')
    upstream.write(`GET ${target.pathname+target.search} HTTP/1.1\r\n`+Object.entries(headers).map(([key,value])=>key+': '+value).join('\r\n')+'\r\n\r\n')
    upstream.write(head)
    socket.pipe(upstream).pipe(socket)
  })
  if(probe){
    let statusLine=''
    const readStatus=chunk=>{
      statusLine+=chunk.toString('ascii',0,64-statusLine.length)
      if(!statusLine.includes('\r\n')&&statusLine.length<64)return
      upstream.off('data',readStatus)
      const code=/^HTTP\/1\.[01] ([1-5][0-9]{2}) /.exec(statusLine)?.[1]
      if(code)report('loopback HTTP '+code)
    }
    upstream.on('data',readStatus)
  }
  upstream.on('error',()=>{report('loopback connection error');socket.destroy()})
  socket.on('error',()=>upstream.destroy())
  socket.on('close',()=>upstream.destroy())
})

server.listen(Number(process.env.UNFOLD_PREVIEW_PORT??3400),'0.0.0.0')
