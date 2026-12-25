import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import { isoCBOR } from "@simplewebauthn/server/helpers"

export async function testAdmin({loadServer,sql,one,owner,staff,admin,cred,cose,proof,origin,rpID,binding,ops,storage,hash}) {
  const id = randomBytes(32).toString("base64url")
  const pass = randomBytes(24).toString("base64url")
  const encoded = await bcrypt.hash(pass,10)
  const web = { BIOMETRIC_CONFIG: { rpID,origin,rpName:"Local" } }
  const db = {createAdminDb:()=>admin}
  let cookie, flags, site=origin
  const jar = {
    get:()=>cookie && {value:cookie},
    set:(name,token,options)=>{cookie=token;flags=options},
    delete:()=>{cookie=undefined},
  }
  const session=loadServer("lib/session.ts",{
    "next/headers":{cookies:async()=>jar,headers:async()=>new Headers({origin:site})},
    "next/server":{connection:async()=>{}}, "@/lib/supabase/admin":db,"@/lib/biometric/config":web,
  })
  const login=loadServer("lib/loginAdmin.ts",{"@/lib/supabase/admin":db,"@/lib/session":session,
    "@/lib/adminAccess":loadServer("lib/adminAccess.ts",{})})
  const upload=loadServer("lib/storage.ts",{"@/lib/supabase/admin":{createAdminDb:()=>({storage:{from:()=>storage}})}})
  const auth=loadServer("lib/biometric/admin-proofs.ts",{
    "@/lib/session":session,"@/lib/supabase/admin":db,"@/lib/storage":upload,
    "./operation-binding":binding,"./config":web,"./operations":ops,
  })
  const email=loadServer("lib/admin-email.ts",{})
  process.env.ADMIN_SESSION_SECRET=randomBytes(32).toString("hex")
  process.env.MONTE_SION_SUPPORT_EMAIL="support@test.invalid"
  const alerts=[]
  const tasks=[]
  process.env.MONTE_SION_SMTP_HOST="smtp.test.invalid"
  process.env.MONTE_SION_SMTP_USER="test"
  process.env.MONTE_SION_SMTP_PASSWORD=randomBytes(24).toString("hex")
  const notifications=loadServer("lib/admin-notifications.ts",{
    "next/server":{after:task=>tasks.push(task())},"@/lib/admin-email":email,
    nodemailer:{createTransport:options=>({sendMail:async message=>alerts.push({options,message})})},
  })
  notifications.notifySupport("admin.password")
  notifications.notifySupport("admin.event.edit")
  await Promise.all(tasks)
  assert.equal(alerts.length,1)
  assert.equal(alerts[0].message.to,"support@test.invalid")
  assert(alerts[0].options.requireTLS && alerts[0].options.disableFileAccess)
  console.log("PASS institutional mail configuration and notification with local transport double")
  const accounts=loadServer("lib/usuariosAdmin.ts",{"bcryptjs":{default:bcrypt},"@/lib/admin-email":email,
    "@/lib/configuracionAdmin":loadServer("lib/configuracionAdmin.tsx",{})})
  const form=values=>{const f=new FormData();for(const [key,value] of Object.entries(values)) f.set(key,value);return f}
  const access=(usuario="owner",password=pass)=>login.adminLogin({},form({usuario,password}))
  const state=()=>session.getAdminSession()
  const ownerUpdate=async statement=>sql("update admin_users set "+statement+" where user_id=$1",[owner])
  const reset=()=>sql("update bio_tx.admin_security set starts=0,locked_until=null,failures=0")
  const signed=(op,args={})=>{
    const output=proof(op,{handle:"admin:"+owner,...args})
    output.response.id=output.response.rawId=id
    return output
  }
  function registration(options, key=id) {
    const clientDataJSON=Buffer.from(JSON.stringify({challenge:options.challenge,type:"webauthn.create",origin,crossOrigin:false})).toString("base64url")
    const credentialId=Buffer.from(key,"base64url")
    const authData=Buffer.concat([hash(rpID),Buffer.from([69,0,0,0,0]),Buffer.alloc(16),
      Buffer.from([0,credentialId.length]),credentialId,Buffer.from(cose,"base64url")])
    const attestationObject=Buffer.from(isoCBOR.encode(new Map([["fmt","none"],["attStmt",new Map()],["authData",authData]]))).toString("base64url")
    return {id:key,rawId:key,type:"public-key",clientExtensionResults:{},response:{clientDataJSON,attestationObject,transports:["internal"]}}
  }
  const signIn=async()=>{
    assert((await access()).success)
    const pending=cookie
    assert.equal(await state(),null)
    const options=await auth.loginOptions()
    const response=signed({options}).response
    assert(await auth.verifyLogin(response))
    assert.notEqual(cookie,pending)
    assert.equal(await auth.verifyLogin(response),false)
    const authorized=cookie
    cookie=pending
    assert.equal(await state(),null)
    cookie=authorized
  }
  const prepare=(k,payload={},file=null)=>auth.prepareAdminProof(k,async()=>({payload,file}))
  const complete=async(k,payload,file)=>{
    const op=await prepare(k,payload,file)
    const result=await auth.finishAdminProof(k,signed(op))
    assert(result.ok,k+" "+result.message)
    return result.value
  }

  await sql("update admin_users set password_hash=$1",[encoded])
  assert.throws(()=>email.optionalAdminEmail("support@test.invalid"))
  assert.throws(()=>email.optionalAdminEmail("no-address"))
  assert.equal(email.optionalAdminEmail(" "),null)
  site="https://other.invalid"
  await assert.rejects(access())
  site=origin
  assert.deepEqual(await access("owner","wrong"),await access("missing"))
  for(const restrict of ["activo=false","activo=true,estado_cuenta='bloqueado'","estado_cuenta='suspendido',suspendido_hasta=null",
    "estado_cuenta='suspendido',suspendido_hasta=now()+interval '1 hour'"]){
    await ownerUpdate(restrict)
    assert.equal((await access()).success,false)
  }
  await ownerUpdate("estado_cuenta='activo',suspendido_hasta=null")
  assert((await access()).success)
  assert(flags.httpOnly && flags.sameSite==="lax" && flags.maxAge===600)
  assert.equal(await state(),null)
  assert.equal((await one("select token_hash from admin_sessions s join bio_tx.admin_flow f on f.session_id=s.id where admin_user_id=$1",[owner])).token_hash,hash(cookie).toString("hex"))
  await assert.rejects(prepare("admin.profile"))
  await assert.rejects(auth.registerOptions("incorrect"))
  const {code}=await one("select bio_tx.issue_admin_enrollment('owner') code")
  const options=await auth.registerOptions(code)
  assert.equal(options.user.name,"owner")
  const registered=registration(options)
  assert(await auth.registerDevice(registered))
  assert.equal(await auth.registerDevice(registered),false)
  await assert.rejects(auth.registerOptions(code))
  assert.equal(await state(),null)
  const old=await auth.loginOptions()
  await sql("update bio_tx.admin_flow set deadline=now()-interval '1 second'")
  assert.equal(await auth.verifyLogin(signed({options:old}).response),false)
  await reset()
  for (const args of [{origin:"https://evil.invalid"},{rpID:"wrong.invalid"},{flags:1}]) {
    const challenge=await auth.loginOptions()
    assert.equal(await auth.verifyLogin(signed({options:challenge},args).response),false)
  }
  await assert.rejects(auth.loginOptions())
  await reset()
  const wrong=await auth.loginOptions()
  const notAdmin=signed({options:wrong}).response
  notAdmin.id=notAdmin.rawId=cred
  assert.equal(await auth.verifyLogin(notAdmin),false)
  await signIn()
  assert.equal((await state()).email,null)
  assert.equal((await state()).devices.length,1)
  assert.equal((await state()).user_id,owner)
  console.log("PASS admin bcrypt, CSRF, unknown user, disabled/suspended/blocked, one-time grant, registration, UV, RP, origin, expiry, lock, login, cookie rotation")

  const op=await prepare("admin.profile",{nombre:"Ana",username:"owner",email:"ana@test.invalid"})
  const done=await Promise.all([1,2].map(()=>auth.finishAdminProof("admin.profile",signed(op))))
  assert.equal(done.filter(x=>x.ok).length,1)
  assert.equal((await state()).email,"ana@test.invalid")
  const changed=await prepare("admin.area",{nombre:"Reservada",code:"reserved"})
  await sql("update admin_areas set propietario_user_id=$1 where codigo='general'",[staff])
  assert.equal((await auth.finishAdminProof("admin.area",signed(changed))).ok,false)
  await assert.rejects(prepare("admin.area",{nombre:"Denegada",code:"denied"}))
  await sql("update admin_areas set propietario_user_id=$1 where codigo='general'",[owner])
  assert.equal((await one("select count(*) from admin_areas where codigo='reserved'")).count,"0")
  await complete("admin.area",{nombre:"Área de prueba",code:"prueba"})
  await sql("update admin_users set debe_cambiar_password=false where user_id=$1",[staff])
  const {code:activation}=await complete("admin.activate",{id:staff})
  assert.equal(activation.length,32)
  await complete("admin.link",{id:staff,email:"juan@test.invalid"})
  const area=await one("select id from admin_areas where codigo='prueba'")
  await assert.rejects(prepare("admin.transfer",{...area,target:staff}))
  await sql("insert into bio_tx.admin_credentials(id,admin_id,public_key,counter,transports,device_type,backed_up) values ('staffkey',$1,$2,0,'{}','singleDevice',false)",[staff,cose])
  await complete("admin.transfer",{...area,target:staff})
  const incoming=await one("insert into admin_areas(codigo,nombre,propietario_user_id) values('new','Nueva',$1) returning id",[staff])
  const invitation=await one("insert into admin_ownership_transfers(area_id,anterior_user_id,nuevo_user_id,solicitado_por) values($1,$2,$3,$2) returning id",[incoming.id,staff,owner])
  await complete("admin.accept",invitation)
  assert.equal((await one("select estado from admin_ownership_transfers where id=$1",[invitation.id])).estado,"aceptada")
  await reset()
  await complete("admin.unlink",{id:staff})
  await complete("admin.manage",{id:staff,op:"activar"})
  await complete("admin.revoke_all",{id:staff})
  assert.equal((await one("select count(*) from bio_tx.admin_credentials where admin_id=$1 and revoked_at is null",[staff])).count,"0")
  const create=await accounts.accountInput("admin.create",form({nombre:"Editora",username:"editora"}))
  const created=await complete("admin.create",create)
  const record=await one("select * from admin_users where username='editora'")
  assert(record.debe_cambiar_password && record.email===null && await bcrypt.compare(accounts.temporaryPassword(created.seed),record.password_hash))
  await reset()
  await complete("admin.enroll")
  const extra=randomBytes(32).toString("base64url")
  const second=await auth.registerOptions("")
  assert(await auth.registerDevice(registration(second,extra)))
  await assert.rejects(auth.registerOptions(""))
  const devices=(await state()).devices
  assert.equal(devices.length,2)
  await complete("admin.revoke",{id:devices.find(d=>!d.current).id})
  assert.equal((await state()).devices.length,1)
  const file=new File(["test"],"foto.jpg",{type:"image/jpeg"})
  const avatar={url:"https://test.invalid/img",filename:file.name,size:file.size,
    attachment:{path:"admin-avatars/foto.jpg",digest:hash("test").toString("hex"),mime:file.type}}
  const badFile=await prepare("admin.avatar",avatar,file)
  await sql("update bio_tx.admin_flow set attachment='oops' where operation_id=$1",[badFile.id])
  assert.equal((await auth.finishAdminProof("admin.avatar",signed(badFile))).ok,false)
  await complete("admin.avatar",avatar,file)
  const input={titulo:"Evento",estado:"publicado",inicio:"2027-12-01T12:00:00Z",speakers:[],newSpeakers:[{nombre:"Invitado",descripcion:""}]}
  await complete("admin.event.create",input)
  const ev=await one("select id from eventos")
  const speaker=await one("select id from oradores_invitados")
  await complete("admin.event.edit",{...input,...ev,speakers:[speaker.id],newSpeakers:[]})
  await complete("admin.event.delete",ev)
  await complete("admin.review.save",{autor:"Ana",visible:true,orden:0})
  const review=await one("select id from resenas")
  await complete("admin.review.visibility",{...review,visible:false})
  await complete("admin.review.delete",review)
  console.log("PASS admin signed review, concurrent replay, owner checks, optional link, accounts, device add/revoke, avatar, events and reviews")
  await reset()
  const pending=await prepare("admin.profile",{nombre:"Cambio",username:"owner",email:null})
  await ownerUpdate("estado_cuenta='suspendido'")
  assert.equal(await state(),null)
  await assert.rejects(auth.finishAdminProof("admin.profile",signed(pending)))
  await ownerUpdate("estado_cuenta='activo'")
  await session.deleteAdminSession()
  assert.equal(cookie,undefined)
  assert.equal(await state(),null)
  await signIn()
  await sql("update admin_sessions set expires_at=now()-interval '1 second' where admin_user_id=$1",[owner])
  assert.equal(await state(),null)
  await signIn()
  const saved=cookie
  await session.deleteAdminSession()
  cookie=saved
  assert.equal(await state(),null)
  await signIn()
  await ownerUpdate("debe_cambiar_password=true")
  assert.equal(await state(),null)
  await assert.rejects(prepare("admin.profile"))
  await complete("admin.password",{hash:await bcrypt.hash(pass+"new",10),previous:hash(encoded).toString("hex")})
  assert.equal(await state(),null)
  assert.equal((await access()).success,false)
  assert((await access("owner",pass+"new")).success)
  const loginOptions=await auth.loginOptions()
  assert(await auth.verifyLogin(signed({options:loginOptions},{count:1}).response))
  const active=(await state()).devices[0]
  const revoke=await prepare("admin.revoke",active)
  assert.equal((await auth.finishAdminProof("admin.revoke",signed(revoke,{count:1}))).ok,false)
  const fresh=await prepare("admin.revoke",active)
  assert((await auth.finishAdminProof("admin.revoke",signed(fresh,{count:2}))).ok)
  assert.equal(await state(),null)
  assert.equal((await one("select count(*) from bio_tx.admin_credentials where revoked_at is not null and admin_id=$1",[owner])).count,"2")
  assert.equal((await one("select count(*) from public.biometric_credentials")).count,"2")
  console.log("PASS admin login with email, suspension, logout, revoked/expired cookie, required password change, counter, revocation and member credential preservation")
}
