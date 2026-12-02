import type {MetadataRoute} from 'next'
import { betaEnabled } from '@/lib/beta'

export default function manifest():MetadataRoute.Manifest {
  return {
    id:'/beta',name:'UNFOLD Private Beta',short_name:'UNFOLD',start_url:betaEnabled?'/home':'/',scope:'/',display:'standalone',
    background_color:'#fbf5ee',theme_color:'#54233f',
    icons:[{src:'/unfold-192.png',sizes:'192x192',type:'image/png'},{src:'/unfold-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/unfold-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}],
  }
}
