import assert from "node:assert/strict"
import { createServer, request } from "node:http"
import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import { once } from "node:events"
import bcrypt from "bcryptjs"
import { SignJWT } from "jose"

const local = createRequire(import.meta.url)

// Solo para el entorno desechable del runner. Auth se simula detrás de un
// proxy local y PostgREST sigue usando los permisos de cada JWT de prueba.
export async function testBrowser({ api, user, session, secret, serviceKey, cred, privateKey, sql, owner }) {
  const { chromium } = local("playwright-core")
  const account = { id:user, aud:"authenticated", role:"authenticated", email:"ana@test.invalid",
    email_confirmed_at:new Date().toISOString(), created_at:new Date().toISOString(), user_metadata:{full_name:"Ana de Auth"}, app_metadata:{} }
  const issue = role => new SignJWT({role,sub:user,session_id:session,amr:[{method:"password"}]})
    .setProtectedHeader({alg:"HS256"}).setIssuedAt().setExpirationTime("10m").sign(Buffer.from(secret))
  const access = await issue("authenticated")
  const anon = await issue("anon")
  const sessionData = {user:account,access_token:access,refresh_token:"local",token_type:"bearer",
    expires_at:Math.floor(Date.now()/1000)+600,expires_in:600}
  let profileMode="missing"
  let confirmationRequired=false
  let resendAttempts=0
  let communityName=null
  let communityProfile
  let communityWrites=0
  const proxy = createServer(async (req,res)=>{
    if(req.url==="/rest/v1/rpc/ms_community_read"){
      return res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify({
        verified:true, viewer:communityName?user:undefined, requests:0, items:[], accountName:communityProfile,
        me:communityName?{id:user,name:communityName,relation:"self"}:null,
      }))
    }
    if(req.url==="/rest/v1/rpc/ms_community_write"){
      let raw=""
      for await(const chunk of req) raw+=chunk
      const {p}=JSON.parse(raw)
      if(p.op==="profile"){
        communityWrites++
        communityName=p.name
      }
      return res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify({ok:true}))
    }
    if (req.url==="/auth/v1/settings") {
      return res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify({
        disable_signup:true,mailer_autoconfirm:true,external:{email:true},
      }))
    }
    if (req.url==="/auth/v1/token?grant_type=password") {
      return res.writeHead(400,{"Content-Type":"application/json"}).end(JSON.stringify({
        code:400,error_code:confirmationRequired?"email_not_confirmed":"invalid_credentials",msg:"Login failed",
      }))
    }
    if(req.url==="/rest/v1/rpc/biometric_recovery_start"){
      return res.writeHead(200,{"Content-Type":"application/json"}).end("true")
    }
    if(req.url==="/auth/v1/resend" || req.url==="/auth/v1/recover"){
      if(req.url==="/auth/v1/resend" && ++resendAttempts>1){
        return res.writeHead(200,{"Content-Type":"application/json"}).end("{}")
      }
      return res.writeHead(500,{"Content-Type":"application/json","sb-request-id":"aaaa1111-0000-0000-0000-111111111111"})
        .end(JSON.stringify({code:"unexpected_failure",msg:"Error sending recovery email"}))
    }
    if(req.url === "/auth/v1/user" && req.headers.authorization === "Bearer "+access){
      res.writeHead(200,{"Content-Type":"application/json"})
      return res.end(JSON.stringify(account))
    }
    if (!req.url.startsWith("/rest/v1/")) return res.writeHead(404).end()
    if (req.url.startsWith("/rest/v1/rpc/biometric_session_is_verified") && profileMode==="unverified") {
      return res.writeHead(200,{"Content-Type":"application/json"}).end("false")
    }
    if (req.url.startsWith("/rest/v1/rpc/biometric_member_profile") && profileMode==="denied") {
      return res.writeHead(403,{"Content-Type":"application/json"}).end(JSON.stringify({code:"42501",message:"Denied"}))
    }
    // Reproducir el esquema anterior mediante una función ausente en PostgREST.
    if (profileMode==="missing" && /^\/rest\/v1\/rpc\/(admin_session_state|biometric_member_profile)\b/.test(req.url)) {
      req.url="/rest/v1/rpc/test_missing_profile_function"
    }
    const forward = request(api+req.url.slice(8),{method:req.method,headers:req.headers},response=>{
      res.writeHead(response.statusCode,response.headers)
      response.pipe(res)
    })
    forward.on("error",()=>res.writeHead(502).end())
    req.pipe(forward)
  })
  proxy.listen(0,"127.0.0.1")
  await once(proxy,"listening")
  const nextServer = spawn(process.execPath,["-e",`
    // Los workers de rutas dinámicas no deben heredar el script de arranque de -e.
    process.execArgv.length = 0
    const server = require("node:http").createServer()
    server.listen(0,"127.0.0.1",async()=>{
      const port = server.address().port
      process.env.WEBAUTHN_ORIGIN = "http://localhost:"+port
      const app = require("next")({dev:true,hostname:"localhost",port})
      await app.prepare()
      server.on("request",app.getRequestHandler())
      process.send(process.env.WEBAUTHN_ORIGIN)
    })
  `],{windowsHide:true,stdio:["ignore","ignore","inherit","ipc"],env:{
    ...process.env, MONTE_SION_SMTP_HOST:"",MONTE_SION_SUPPORT_EMAIL:"support@test.invalid", NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",
    NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:"+proxy.address().port,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:anon,NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,
    SUPABASE_SERVICE_ROLE_KEY:serviceKey,WEBAUTHN_RP_ID:"localhost",WEBAUTHN_RP_NAME:"Local",ADMIN_SESSION_SECRET:secret,
  }})
  let browser
  try{
    const [origin] = await once(nextServer,"message",{signal:AbortSignal.timeout(45000)})
    browser = await chromium.launch({executablePath:process.env.MONTE_SION_CHROME})
    const page = await browser.newPage({viewport:{width:390,height:844},colorScheme:"dark"})
    page.setDefaultTimeout(30000)
    await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort())
    await page.route("**/_next/image?**",route=>route.abort())
    const errors=[]
    page.on("pageerror",err=>errors.push(err.message))
    page.on("console",message=>{if(message.text().includes("children with the same key")) errors.push(message.text())})
    const button = name => page.getByRole("button",{name,exact:true})
    await page.goto(origin+"/login")
    await page.locator("#login-email").fill(account.email)
    await page.locator("#login-password").fill("local-invalid")
    await button("Continuar").click()
    await page.getByText(/Revisa el correo y la contraseña de tu cuenta de miembro/).waitFor()
    await button("¿Olvidaste tu contraseña?").click()
    await page.waitForURL(origin+"/login?mode=forgot")
    await page.getByText(/Si tu correo está registrado, recibirás un código/).waitFor()
    await page.locator("#recovery-email").fill(account.email)
    await button("Enviar código").click()
    await page.getByText(/No se pudo enviar el código por correo.*Referencia 11111111/).waitFor()
    assert.equal((await page.context().cookies()).some(c=>c.name==="monte_recovery"),false)
    assert.equal(page.url(),origin+"/login?mode=forgot")
    await button("Volver al inicio de sesión").click()
    await page.waitForURL(origin+"/login")
    await button("Regístrate").click()
    await page.locator("#register-name").fill("Ana")
    await page.locator("#register-email").fill(account.email)
    await page.locator("#register-password").fill("local-password")
    await page.locator("#register-confirm-password").fill("local-password")
    await button("Continuar").click()
    await page.getByText(/El registro de miembros está cerrado/).waitFor()
    await button("Volver al inicio de sesión").click()
    await page.locator("#login-email").waitFor()
    console.log("PASS browser distinguishes a rejected member password from closed registration")
    confirmationRequired=true
    await page.locator("#login-email").fill(account.email)
    await page.locator("#login-password").fill("local-pending")
    await button("Continuar").click()
    await page.locator("#register-code").waitFor()
    assert(!page.url().includes(account.email))
    assert.equal(await page.locator("#confirm-email-password").inputValue(),"")
    assert.equal(resendAttempts,0)
    await button("Reenviar código").click()
    await page.getByText(/No se pudo enviar el código por correo/).waitFor()
    assert.equal(resendAttempts,1)
    await button("Reenviar código").click()
    await page.getByText(/Si hay un registro pendiente/).waitFor()
    assert.equal(resendAttempts,2)
    await button("Volver al inicio de sesión").click()
    await page.locator("#login-email").waitFor()
    confirmationRequired=false
    console.log("PASS Chrome recovery and resend HTTP 500, resume pending signup without duplicate email")
    await page.context().addCookies([{name:"sb-127-auth-token",url:origin,
      value:"base64-"+Buffer.from(JSON.stringify(sessionData)).toString("base64url")}])
    await page.goto(origin+"/comunidad?continuar=post")
    await page.getByText("Continuar como Ana de Auth",{exact:true}).waitFor()
    assert.equal(await page.locator("#ms-public-name, input[name=name]").count(),0)
    assert.equal(communityWrites,0)
    await button("Continuar").click()
    await page.locator(".ms-account .ms-avatar").waitFor()
    await page.locator('input[name="title"]').waitFor()
    assert.equal(communityName,"Ana de Auth")
    assert.equal(communityWrites,1)
    communityProfile="Ana María de los Ángeles Fernández López"
    await page.goto(origin+"/comunidad")
    await page.getByText("Continuar como "+communityProfile,{exact:true}).waitFor()
    await page.getByText(/mensajes anteriores/).waitFor()
    await button("Continuar").click()
    await page.locator(".ms-account .ms-avatar").waitFor()
    assert.equal(communityName,communityProfile)
    await page.reload()
    await page.locator(".ms-account .ms-avatar").waitFor()
    assert.equal(await page.locator("#ms-continue").count(),0)
    assert.equal(communityWrites,2)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    communityProfile=null
    await page.reload()
    await page.getByText(/Completa tu nombre en Mi perfil/).waitFor()
    assert(!(await page.locator(".msc").innerText()).includes(account.email))
    assert.equal(communityWrites,2)
    console.log("PASS Comunidad usa el nombre de Auth o del perfil, sin apodos ni correos")
    const cdp=await page.context().newCDPSession(page)
    await cdp.send("WebAuthn.enable")
    const { authenticatorId }=await cdp.send("WebAuthn.addVirtualAuthenticator",{options:{
      protocol:"ctap2",transport:"internal",hasResidentKey:true,hasUserVerification:true,
      isUserVerified:true,automaticPresenceSimulation:true,
    }})
    await cdp.send("WebAuthn.addCredential",{authenticatorId,credential:{
      credentialId:Buffer.from(cred,"base64url").toString("base64"),rpId:"localhost",isResidentCredential:true,
      privateKey:privateKey.export({type:"pkcs8",format:"der"}).toString("base64"),
      userHandle:Buffer.from(user).toString("base64"),signCount:0,
    }})
    // Retener la llamada nativa para comprobar el DOM antes de que Chrome
    // firme. Al continuar se usa la credencial virtual real del navegador.
    await page.addInitScript(()=>{
      const get=navigator.credentials.get.bind(navigator.credentials)
      window.prompts=0
      navigator.credentials.get=async options=>{
        window.prompts++
        if(sessionStorage.holdPrompt){
          delete sessionStorage.holdPrompt
          const approved=await new Promise(resolve=>{window.approve=resolve})
          delete window.approve
          if(!approved) throw new DOMException("Cancelled","NotAllowedError")
        }
        return get(options)
      }
    })
    const hold=()=>page.evaluate(()=>{sessionStorage.holdPrompt="yes"})
    const prompt=async(approved=true,expected=1)=>{
      await page.waitForFunction(()=>!!window.approve)
      assert.equal(await page.evaluate(()=>window.prompts),expected)
      assert.equal(await page.locator("dialog[open], main:visible button:visible, header:visible, footer:visible, video").count(),0)
      assert.equal(await page.getByText("Total de confirmaciones").count(),0)
      await page.evaluate(value=>window.approve(value),approved)
    }
    await page.context().addCookies([{name:"montesion_admin_session",url:origin,value:"a".repeat(64)}])
    await page.goto(origin+"/perfil")
    await page.getByRole("heading",{name:"Ana de Auth",exact:true}).waitFor()
    await page.getByText(account.email,{exact:true}).first().waitFor()
    await page.getByText(/La edición del perfil y la consulta de inscripciones/).waitFor()
    await button("Cerrar sesión").waitFor()
    assert.equal(await button("Confirmar mis datos").count(),0)
    assert.equal(await page.getByLabel("Correo electrónico opcional").count(),0)
    for (const route of ["/login","/login?mode=forgot","/login/admin","/admin"]) {
      await page.goto(origin+route)
      await page.waitForURL(origin+"/perfil")
    }
    profileMode="unverified"
    await page.goto(origin+"/camp/acceso")
    await page.waitForURL(origin+"/login")
    await page.goto(origin+"/perfil")
    await page.waitForURL(origin+"/login")
    profileMode="denied"
    await page.goto(origin+"/perfil")
    await button("Reintentar").waitFor()
    assert.equal(await page.getByText("Ana de Auth",{exact:true}).count(),0)
    console.log("PASS perfil sin RPC, cookie administrativa antigua, sesión sin verificar y denegación sin datos")
    profileMode="full"
    await sql("revoke select on public.profiles from authenticated")
    await sql("delete from biometric_verified_sessions where session_id=$1",[session])
    await hold()
    await page.goto(origin+"/login?mode=verify")
    await prompt()
    await page.waitForURL(origin+"/perfil")
    await hold()
    await page.goto(origin+"/camp/acceso")
    await prompt()
    await page.getByRole("heading",{name:"Acceso al campamento"}).waitFor()
    assert.equal((await sql("select count(*) from camp_registrations where checked_in_at is not null"))[0].count,"0")
    await hold()
    await page.goto(origin+"/camp/ticket/CMS26-TEST")
    await prompt()
    await page.getByText("Registro confirmado",{exact:true}).waitFor()
    console.log("PASS automatic member login, camp access before camera and signed ticket view")
    await sql("update profiles set role='staff' where id=$1",[user])
    await page.goto(origin+"/camp/acceso")
    await page.waitForURL(origin+"/no-autorizado")
    await page.goto(origin+"/velada/asistencias")
    await page.getByText("Total de confirmaciones").waitFor()
    await sql("update profiles set role='member' where id=$1",[user])
    await page.goto(origin+"/velada/asistencias")
    await page.waitForURL(origin+"/no-autorizado")
    await sql("update profiles set role='admin' where id=$1",[user])
    console.log("PASS camp access with private profiles, staff denied and unverified redirected")
    profileMode="denied"
    await page.goto(origin+"/perfil")
    await button("Reintentar").waitFor()
    profileMode="full"
    await button("Reintentar").click()
    await page.getByRole("heading",{name:"Ana",exact:true}).waitFor()
    await button("Confirmar mis datos").click()
    const dialog=page.getByRole("dialog",{name:"Revisa la operación"})
    await dialog.waitFor()
    assert((await dialog.innerText()).includes(account.email))
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth))
    await button("Cancelar").click()
    await page.getByText("Operación cancelada.",{exact:true}).waitFor()
    await button("Confirmar mis datos").click()
    await button("Autorizar").click()
    await page.getByText("Datos actuales confirmados",{exact:true}).waitFor()
    await page.setViewportSize({width:1280,height:800})
    await page.emulateMedia({colorScheme:"light"})
    await page.getByLabel("Nombre del perfil").fill("Nombre de prueba")
    await button("Guardar y confirmar nombre").click()
    await dialog.waitFor()
    assert((await dialog.innerText()).includes("Nombre de prueba"))
    await button("Autorizar").click()
    await page.getByRole("heading",{name:"Nombre de prueba",exact:true}).waitFor()
    assert.deepEqual(errors,[])
    assert.equal((await sql("select count(*) from public.biometric_operations where state='consumed' and operation like 'profile.%'"))[0].count,"2")
    await hold()
    await page.goto(origin+"/velada/asistencias")
    await prompt(false)
    await button("Reintentar").waitFor()
    assert.equal(await page.getByText("Total de confirmaciones").count(),0)
    assert.equal(await page.evaluate(()=>window.prompts),1)
    await button("Reintentar").click()
    await page.getByText("Total de confirmaciones").waitFor()
    await hold()
    await page.reload()
    await prompt()
    await page.getByText("Total de confirmaciones").waitFor()
    await hold()
    await page.evaluate(()=>{
      Object.defineProperty(document,"hidden",{value:true,configurable:true})
      document.dispatchEvent(new Event("visibilitychange"))
    })
    await page.getByText("Total de confirmaciones").waitFor({state:"detached"})
    assert.equal(await page.evaluate(()=>window.prompts),1)
    await page.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event("visibilitychange"))
    })
    await prompt(true,2)
    await page.getByText("Total de confirmaciones").waitFor()
    // Una solicitud por visita o reintento, incluso con Strict Mode.
    const reads=await sql(`select operation,count(*)::int as starts from biometric_operations
      where operation in ('attendance.read','camp.ticket') group by operation order by operation`)
    assert.deepEqual(reads,[{operation:"attendance.read",starts:5},{operation:"camp.ticket",starts:1}])
    assert.deepEqual(errors,[])
    console.log("PASS informe bloqueado hasta la firma, reintento, recarga y regreso a la pestaña sin duplicados")
    console.log("PASS Chrome, Next.js, perfil móvil y escritorio, diálogo, cancelación y dos firmas WebAuthn virtuales")
    await page.context().clearCookies()
    const pass = "Temporary-local-2026"
    const next = "Replacement-local-2026"
    await sql("update admin_users set password_hash=$1,debe_cambiar_password=true where user_id=$2",[await bcrypt.hash(pass,10),owner])
    const [{code}] = await sql("select bio_tx.issue_admin_enrollment('owner') code")
    const login = async password => {
      await page.goto(origin+"/login/admin")
      await page.locator("#admin-usuario").fill("owner")
      await page.locator("#admin-password").fill(password)
      await button("Iniciar sesión").click()
    }
    await login(pass)
    await page.getByLabel("Código de activación").fill(code)
    await button("Registrar y verificar dispositivo").click()
    await page.getByLabel("Contraseña actual").fill(pass)
    await page.getByLabel("Nueva contraseña").fill(next)
    await page.getByLabel("Confirmar contraseña").fill(next)
    await button("Actualizar contraseña").click()
    await button("Autorizar").click()
    await page.locator("#admin-usuario").waitFor()
    await hold()
    await login(next)
    await prompt()
    await page.waitForURL(origin+"/perfil")
    for (const route of ["/login","/login/admin"]) {
      await page.goto(origin+route)
      await page.waitForURL(origin+"/perfil")
    }
    await page.getByText("Dispositivos registrados · 1").waitFor()
    await page.getByText("Sin correo electrónico",{exact:true}).first().waitFor()
    await page.getByLabel("Correo electrónico opcional").fill("owner@test.invalid")
    await button("Guardar y confirmar datos").click()
    await button("Autorizar").click()
    await page.getByText("owner@test.invalid",{exact:true}).first().waitFor()
    await button("Cerrar sesión").click()
    await page.locator("#admin-usuario").waitFor()
    await page.goto(origin+"/admin")
    await page.locator("#admin-usuario").waitFor()
    assert.deepEqual(errors,[])
    console.log("PASS Chrome admin registro, verificación, cambio obligatorio, acceso, perfil, correo y cierre")
    await page.context().clearCookies()
    const beforePublic=(await sql("select count(*) from biometric_operations"))[0].count
    await page.goto(origin+"/velada")
    await page.getByRole("button",{name:"CONFIRMAR ASISTENCIA",exact:true}).click()
    await page.getByText("Tu asistencia está confirmada.",{exact:true}).waitFor()
    await page.reload()
    await page.getByText("Tu asistencia está confirmada.",{exact:true}).waitFor()
    assert.equal((await sql("select count(*) from asistencias_eventos"))[0].count,"1")
    assert.equal((await sql("select count(*) from biometric_operations"))[0].count,beforePublic)
    console.log("PASS velada pública, cookie de asistencia y ausencia de operaciones privadas")
    assert.deepEqual(errors,[])
  } finally {
    await browser?.close()
    nextServer.kill()
    proxy.closeAllConnections()
    proxy.close()
  }
}
