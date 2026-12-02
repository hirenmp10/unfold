import 'server-only'
import sharp from 'sharp'
import {limitedBody,RequestError} from './http'

export async function privateWebP(request:Request) {
  const type=request.headers.get('content-type')
  if (!type || !['image/jpeg','image/png','image/webp'].includes(type)) throw new RequestError(415,'Choose a JPEG, PNG or WebP image.')
  const body=await limitedBody(request,4*1024*1024)
  try {
    const source=sharp(body,{limitInputPixels:16_000_000})
    const metadata=await source.metadata()
    if (!metadata.format || !['jpeg','png','webp'].includes(metadata.format) || (metadata.pages??1)>1) throw new Error('Unsupported photo')
    return await source.rotate().resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toBuffer()
  } catch {
    throw new RequestError(400,'Choose a valid still image under 16 megapixels.')
  }
}
