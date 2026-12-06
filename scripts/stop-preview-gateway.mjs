import {readdir,readFile,realpath,stat} from 'node:fs/promises'
import {basename} from 'node:path'

const origin=process.env.UNFOLD_PREVIEW_ORIGIN
if(process.env.CODESPACES!=='true'||!/^https:\/\/[a-z0-9-]+-3400\.app\.github\.dev$/.test(origin??'')){
  throw new Error('Gateway replacement is limited to this Codespace.')
}
const cwd=await realpath(process.cwd())
const uid=process.getuid()
for(const entry of await readdir('/proc')){
  if(!/^\d+$/.test(entry))continue
  const directory='/proc/'+entry
  let matches
  try {
    if((await stat(directory)).uid!==uid)continue
    const argv=(await readFile(directory+'/cmdline','utf8')).split('\0').filter(Boolean)
    if(argv.length!==2||basename(argv[0])!=='node'||argv[1]!=='scripts/protected-preview.mjs')continue
    if(await realpath(directory+'/cwd')!==cwd)continue
    const env=(await readFile(directory+'/environ','utf8')).split('\0')
    matches=env.includes('UNFOLD_PREVIEW_ORIGIN='+origin)&&!env.some(value=>value.startsWith('UNFOLD_PREVIEW_PORT=')&&value!=='UNFOLD_PREVIEW_PORT=3400')
  } catch {continue}
  if(matches){
    try {process.kill(Number(entry),'SIGTERM')}
    catch(error){if(error.code!=='ESRCH')throw error}
  }
}
