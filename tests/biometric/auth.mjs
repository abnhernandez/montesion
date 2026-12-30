import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"

// No se inicia ninguna sesión externa. Se comprueban las acciones reales y la
// firma de SimpleWebAuthn usando transportes de Auth y cookies en memoria.
export async function testAuth({ loadServer, user, session, cred, cose, proof, registrationProof, rpID, origin }) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = origin
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "local"
  process.env.BIOMETRIC_RECOVERY_SECRET = randomBytes(32).toString("hex")
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "montesion-kfcw.vercel.app"
  process.env.VERCEL_ENV = "production"
  process.env.WEBAUTHN_RP_ID = "localhost"
  process.env.WEBAUTHN_ORIGIN = "http://localhost:3000"
  const config = () => loadServer("lib/biometric/config.ts",{}).BIOMETRIC_CONFIG
  assert.equal(config().origin,"https://montesion-kfcw.vercel.app")
  assert.equal(config().rpID,"montesion-kfcw.vercel.app")
  delete process.env.WEBAUTHN_ORIGIN
  delete process.env.WEBAUTHN_RP_ID
  assert.equal(config().origin,"https://montesion-kfcw.vercel.app")
  process.env.VERCEL_ENV = "preview"
  process.env.VERCEL_URL = "preview.invalid"
  assert.equal(config().origin,"")
  process.env.VERCEL_ENV = "production"
  process.env.WEBAUTHN_ORIGIN = "http://test.invalid"
  assert.equal(config().origin,"")
  process.env.WEBAUTHN_ORIGIN = "https://test.invalid"
  assert.equal(config().rpID,rpID)
  process.env.WEBAUTHN_ORIGIN = "https://another.invalid/"
  process.env.WEBAUTHN_RP_ID = rpID
  assert.equal(config().origin,"")
  process.env.WEBAUTHN_ORIGIN = " "+origin+":443/ "
  assert.equal(config().origin,origin)
  let requestOrigin = origin
  let failures = 0
  let saveError = null
  const email = "ana@test.invalid"
  const account = { id:user, email, email_confirmed_at:new Date().toISOString() }
  const claims = { sub:user, session_id:session, amr:[{method:"password"}] }
  const signedIn = { data: {user:account, session:{access_token:"local-only"}} }
  let granted = false
  let registered = false
  let reset = false
  let challenge
  let recovery
  let cookie
  let signups=0
  let registrationError=null
  let emailError=null
  const emailRequests=[]
  let passwordError=null
  const auth = {
    signUp:async()=>{signups++;return {data:{session:null},error:registrationError}},
    signInWithPassword:async()=>passwordError?{data:{user:null,session:null},error:passwordError}:signedIn,
    verifyOtp:async()=>signedIn,
    getClaims:async()=>({data:{claims}}),
    getUser:async()=>({data:{user:account}}),
    signOut:async()=>({error:null}),
    resend:async params=>{emailRequests.push(params);return {error:emailError}},
    signInWithOtp:async params=>{emailRequests.push(params);return {error:emailError}},
    resetPasswordForEmail:async address=>{emailRequests.push(address);return {error:emailError}},
    admin:{
      getUserById:async()=>({data:{user:account}}),
      updateUserById:async(id,changes)=>{
        assert.equal(id,user)
        assert.equal(changes.password,"new-password")
        reset=true
        return {error:null}
      },
    },
  }
  const db = {
    auth,
    from(table) {
      const row = () => {
        switch(table) {
        case "biometric_credentials":return {id:cred,public_key:cose,counter:0,transports:[]}
        case "biometric_password_recoveries":return {...recovery}
        case "biometric_enrollment_grants":return granted?{session_id:session}:null
        case "biometric_challenges":{
          const saved = challenge
          challenge = undefined
          return saved ? {challenge:saved} : null
        }
        case "biometric_security":return {failed_attempts:0,locked_until:null}
        default:return null
        }
      }
      return {
        select(){return this}, eq(){return this}, gt(){return this}, neq(){return this},
        delete(){return this}, maybeSingle(){return {data:row()}},
        limit(){return {data:registered?[row()]:[]}},
        update(fields){Object.assign(recovery,fields);return this},
        upsert(fields){
          if(table==="biometric_enrollment_grants")granted=fields.user_id===user&&fields.session_id===session
          if(table==="biometric_challenges")challenge=fields.challenge
          return {error:null}
        },
        then(resolve){resolve({data:[row()]})},
      }
    },
    async rpc(name,args) {
      switch(name){
      case "biometric_attempt":
        assert.equal(args.p_success,false)
        return {data:{locked:false,attempts:++failures}}
      case "biometric_finalize_registration":
        assert(granted && !registered)
        assert.equal(args.p_session_id,session)
        assert.equal(args.p_user_id,user)
        assert.equal(args.p_credential_id,cred)
        assert.equal(args.p_public_key,cose)
        if(saveError) return {error:saveError}
        granted=false
        registered=true
        return {data:true}
      case "biometric_recovery_start":
        recovery={...args,token_hash:args.p_token_hash,email,state:"email",expires_at:new Date(Date.now()+60000).toISOString()}
        return {data:true}
      case "biometric_recovery_reserve_email":return {data:email}
      case "biometric_finalize_password_recovery":
      case "biometric_finalize_authentication":
        assert.equal(args.p_credential_id,cred)
        return {data:{locked:false,attempts:0}}
      default:throw Error("Unexpected RPC "+name)
      }
    },
  }
  const mocks = {
    "@/lib/supabase/admin":{createAdminDb:()=>db},
    "@/lib/supabase/server":{createSupabaseServerClient:async()=>db},
    "@/lib/biometric/config":{BIOMETRIC_CONFIG:config()},
    "@supabase/supabase-js":{createClient:()=>db},
    "next/headers":{headers:async()=>new Headers({origin:requestOrigin}),
      cookies:async()=>({set:(_name,value)=>{cookie=value},get:()=>({value:cookie})})},
  }
  mocks["@/lib/biometric/session"]=loadServer("lib/biometric/session.ts",mocks)
  mocks["@/lib/auth/email-otp"]=loadServer("lib/auth/email-otp.ts",mocks)
  const login=loadServer("lib/login-actions.ts",mocks)
  const registration=loadServer("lib/register-actions.ts",mocks)
  const biometric=loadServer("lib/biometric.ts",mocks)
  const recoveryActions=loadServer("lib/password-recovery-actions.ts",mocks)
  const form=new FormData()
  for(const [key,value] of Object.entries({name:"Ana",email,password:"new-password",confirmPassword:"new-password",code:"123456"}))
    form.set(key,value)
  const originalFetch=globalThis.fetch
  const originalWarn=console.warn
  const logs=[]
  try {
    console.warn=(...args)=>logs.push(args)
    const settings={disable_signup:true,mailer_autoconfirm:true,external:{email:true}}
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,origin+"/auth/v1/settings")
      assert.equal(options.cache,"no-store")
      assert.deepEqual(options.headers,{apikey:"local"})
      return Response.json(settings)
    }
    assert.match((await registration.registerAccount(form)).message,/registro de miembros está cerrado/)
    assert((await login.signInWithCredentials(form)).requiresBiometric)
    settings.disable_signup=false
    assert.match((await registration.registerAccount(form)).message,/confirmación por correo/)
    assert.equal(signups,0)
    settings.mailer_autoconfirm=false
    registrationError={code:"signup_disabled",status:422}
    assert.match((await registration.registerAccount(form)).message,/registro de miembros está cerrado/)
    registrationError=null
    assert((await registration.registerAccount(form)).success)
    assert.equal(signups,2)
    registrationError={status:500,message:"Error sending confirmation email"}
    assert.match((await registration.registerAccount(form)).message,/No se pudo enviar el código/)
    registrationError=null
    emailError={status:500,message:"Error sending recovery email "+email+" 123456"}
    const recoveryFailed=await recoveryActions.requestPasswordRecovery(form)
    assert.equal(recoveryFailed.success,false)
    assert.match(recoveryFailed.message,/No se pudo enviar el código/)
    assert.equal(cookie,undefined)
    assert.deepEqual(logs.at(-1),["[AUTH] email_otp",{
      type:"recovery",status:500,reason:"email_send_failed",requestId:null,
    }])
    assert.equal((await registration.resendRegistrationCode(form)).success,false)
    assert.equal((await registration.requestEnrollmentCode()).success,false)
    assert.deepEqual(emailRequests,[email,{type:"signup",email},{email,options:{shouldCreateUser:false}}])
    emailError={status:429,code:"over_email_send_rate_limit"}
    assert.match((await registration.resendRegistrationCode(form)).message,/límite de envíos/)
    emailError={status:422,code:"email_address_not_authorized"}
    assert.match((await registration.requestEnrollmentCode()).message,/no admite envíos/)
    emailError={status:404,code:"user_not_found"}
    assert.deepEqual(await registration.resendRegistrationCode(form),{success:true})
    assert.deepEqual(await recoveryActions.requestPasswordRecovery(form),{success:true})
    const previousCookie=cookie
    emailError={status:503,code:email,message:"new-password"}
    assert.equal((await recoveryActions.requestPasswordRecovery(form)).success,false)
    assert.equal(cookie,previousCookie)
    emailError=null
    assert((await registration.resendRegistrationCode(form)).success)
    assert((await registration.requestEnrollmentCode()).success)
    assert(!JSON.stringify(logs).includes("123456"))
    console.log("PASS OTP delivery errors, single requests, neutral account responses and recovery cookie")
    for(const [code,status,expected] of [
      ["invalid_credentials",400,/correo y la contraseña/],["email_not_confirmed",400,/confirmar tu correo/],
      ["over_request_rate_limit",429,/Demasiados/],["unexpected_failure",500,/servicio de acceso/],
    ]){
      passwordError={code,status,message:email+" new-password"}
      const failed=await login.signInWithCredentials(form)
      assert.equal(failed.success,false)
      assert.equal(Boolean(failed.confirmationRequired),code==="email_not_confirmed")
      assert.match(failed.message,expected)
      assert.deepEqual(logs.at(-1),["[AUTH] member_login",{status,code}])
    }
    assert(!JSON.stringify(logs).includes(email))
    assert(!JSON.stringify(logs).includes("new-password"))
  } finally {
    passwordError=null
    globalThis.fetch=originalFetch
    console.warn=originalWarn
  }
  console.log("PASS existing member access with closed registration, signup settings, login diagnostics and log privacy")
  assert.match((await biometric.beginRegistration()).message,/código de correo/)
  assert.equal((await registration.confirmRegistration(form)).next,"enroll")
  assert(granted)
  requestOrigin="https://other.invalid"
  assert.match((await biometric.beginRegistration()).message,/dirección/)
  assert.equal(challenge,undefined)
  assert.equal(failures,0)
  requestOrigin=origin
  const first=await biometric.beginRegistration()
  assert.equal(first.options.rp.id,rpID)
  assert.equal(first.options.authenticatorSelection.userVerification,"required")
  const wrongOrigin=registrationProof(first.options,cred,"https://other.invalid")
  assert.equal((await biometric.finishRegistration(wrongOrigin)).success,false)
  assert.equal(failures,1)
  assert(!registered)
  assert.match((await biometric.finishRegistration(wrongOrigin)).message,/ya se utilizó/)
  const second=await biometric.beginRegistration()
  saveError={code:"PGRST202",message:email+" "+cred}
  const originalError=console.error
  try {
    console.error=(...args)=>logs.push(args)
    const failed=await biometric.finishRegistration(registrationProof(second.options,cred))
    assert.match(failed.message,/guardar la clave/)
    assert.deepEqual(logs.at(-1),["[BIOMETRIC] biometric_finalize_registration",{code:"PGRST202"}])
    assert(!registered && granted && failures===1)
  } finally {
    console.error=originalError
    saveError=null
  }
  const retry=await biometric.beginRegistration()
  assert((await biometric.finishRegistration(registrationProof(retry.options,cred))).success)
  assert(registered && !granted)
  console.log("PASS production site, origin validation before and after approval, single-use challenge and member registration")
  assert((await login.signInWithCredentials(form)).requiresBiometric)
  const {options}=await biometric.beginAuthentication()
  assert((await biometric.finishAuthentication(proof({options}).response)).success)
  assert((await recoveryActions.requestPasswordRecovery(form)).success)
  assert((await recoveryActions.confirmPasswordRecoveryEmail(form)).success)
  const recoveryOptions=await recoveryActions.beginPasswordReset(form)
  const response=proof({options:recoveryOptions}).response
  form.set("password","another-password")
  form.set("confirmPassword","another-password")
  assert.equal((await recoveryActions.finishPasswordReset(response,form)).success,false)
  assert(!reset)
  form.set("password","new-password")
  form.set("confirmPassword","new-password")
  assert((await recoveryActions.finishPasswordReset(response,form)).success)
  assert(reset)
  console.log("PASS signup, OTP grant, password login, WebAuthn login, recovery and password binding (mock Auth)")
}
