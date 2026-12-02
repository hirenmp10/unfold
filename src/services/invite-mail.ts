import 'server-only'
import nodemailer from 'nodemailer'

function mailSettings() {
  const {BETA_INVITE_MAIL_ENABLED:enabled,BETA_SMTP_HOST:host,BETA_SMTP_PORT:port,
    BETA_SMTP_USER:user,BETA_SMTP_PASSWORD:pass,BETA_SMTP_FROM:from,APP_ORIGIN:origin}=process.env
  if(enabled!=='true'||!host?.match(/^[A-Za-z0-9.-]+$/)||!['465','587'].includes(port??'')||!user||!pass||!from?.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)||!origin?.startsWith('https://'))return null
  return {host,port:Number(port),user,pass,from,origin}
}

export const inviteMailConfigured=()=>Boolean(mailSettings())

export async function sendInvite(email:string,code:string) {
  const config=mailSettings()
  if(!config)return false
  const link=new URL('/register',config.origin)
  link.hash=new URLSearchParams({invite:code}).toString()
  const transport=nodemailer.createTransport({
    host:config.host,port:config.port,secure:config.port===465,requireTLS:true,
    auth:{user:config.user,pass:config.pass},connectionTimeout:4500,greetingTimeout:4500,socketTimeout:6000,
  })
  try {
    await transport.sendMail({
      from:{name:'UNFOLD',address:config.from},to:email,subject:'Your invitation to UNFOLD',
      text:'You’re invited to UNFOLD. Open '+link.href+' with this email address. The invitation expires in 48 hours and works once.',
      html:'<div style="font-family:Georgia,serif;color:#392235"><h1>unfold.</h1><p>You’re invited to a more considered way to meet someone.</p><p><a href="'+link.href+'">Accept your private invitation</a></p><p>Use the email address that received this message. Your invitation expires in 48 hours and can be used once.</p></div>',
    })
    return true
  } catch {return false}
}
