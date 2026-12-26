import bcrypt from "bcryptjs"
import assert from "node:assert/strict"
import { randomUUID, randomBytes, createHash, generateKeyPairSync, sign } from "node:crypto"
import { createRequire } from "node:module"
import { readFileSync, readdirSync } from "node:fs"
import { spawn } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { SignJWT } from "jose"
import { createClient } from "@supabase/supabase-js"
import { isoCBOR } from "@simplewebauthn/server/helpers"
import ts from "typescript"
import { testAdmin } from "./admin.mjs"
import { testAuth } from "./auth.mjs"
import { rehearsalSQL } from "../../supabase/checks/ensayo.mjs"

const local = createRequire(import.meta.url)
const { Client, Pool } = local("pg")
assert.equal(process.env.PGHOST, "127.0.0.1")
assert.equal(process.env.MONTE_SION_TEST_CLUSTER, "disposable")
const db = "test_bio_" + randomBytes(8).toString("hex")
const parent = new Client({ database: "postgres" })
const pool = new Pool({ database: db, max: 6 })
const sql = async (query, params) => (await pool.query(query, params)).rows
const one = async (query, params) => (await sql(query, params))[0]
const ids = Array.from({ length: 13 }, () => randomUUID())
const [user, session, other, session2, session3, course, church, lesson, moduleId, owner, event, ticket, staff] = ids
const cred = randomBytes(32).toString("base64url")
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" })
const jwk = publicKey.export({ format: "jwk" })
const cose = Buffer.from(isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],
  [-2,Buffer.from(jwk.x,"base64url")],[-3,Buffer.from(jwk.y,"base64url")]]))).toString("base64url")
const origin = "https://test.invalid"
const rpID = "test.invalid"
const hash = data => createHash("sha256").update(data).digest()
let rest
let api
let admin
let current = { user: { id: user }, sessionId: session }
let ops
let uploads=0
const storage = {upload:async()=>{uploads++;return {error:null}},remove:async()=>{uploads--}}
const binding = loadServer("lib/biometric/operation-binding.ts",{})

function proof(op, overrides = {}) {
  const client = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: op.options.challenge,
    origin: overrides.origin ?? origin, crossOrigin: false }))
  const auth = Buffer.concat([hash(overrides.rpID ?? rpID), Buffer.from([overrides.flags ?? 5,0,0,0,overrides.count ?? 0])])
  const signature = sign("sha256", Buffer.concat([auth, hash(client)]), privateKey)
  if (overrides.corrupt) signature[0] ^= 1
  return { id: op.id, response: { id: cred, rawId: cred, type: "public-key", clientExtensionResults: {},
    response: { clientDataJSON: client.toString("base64url"), authenticatorData: auth.toString("base64url"),
      signature: signature.toString("base64url"), userHandle: Buffer.from(overrides.handle ?? user).toString("base64url") } } }
}

function registrationProof(options, key, site = origin) {
  const clientDataJSON=Buffer.from(JSON.stringify({challenge:options.challenge,type:"webauthn.create",origin:site,crossOrigin:false})).toString("base64url")
  const credentialId=Buffer.from(key,"base64url")
  const authData=Buffer.concat([hash(rpID),Buffer.from([69,0,0,0,0]),Buffer.alloc(16),
    Buffer.from([0,credentialId.length]),credentialId,Buffer.from(cose,"base64url")])
  const attestationObject=Buffer.from(isoCBOR.encode(new Map([["fmt","none"],["attStmt",new Map()],["authData",authData]]))).toString("base64url")
  return {id:key,rawId:key,type:"public-key",clientExtensionResults:{},response:{clientDataJSON,attestationObject,transports:["internal"]}}
}

// Carga las funciones reales del proyecto aislando solo el contexto de Next.
export function loadServer(path, mocks) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function("require","exports",outputText)(id => id === "server-only" ? {} : mocks[id] ?? local(id), exports)
  return exports
}

async function setup() {
  await parent.connect()
  for (const role of ["anon","authenticated","service_role"]) {
    if (!(await parent.query("select from pg_roles where rolname=$1",[role])).rowCount)
      await parent.query("create role " + role + " nologin")
  }
  await parent.query("create database " + db)
  await sql(readFileSync("tests/biometric/fixture.sql","utf8"))
  // La migración se prueba sobre identidades ya pobladas. Ninguna procede de producción.
  const legacyHash=await bcrypt.hash(randomBytes(20).toString("hex"),10)
  await sql(`insert into public.admin_users(user_id,username,nombre,activo,estado_cuenta,password_hash,debe_cambiar_password)
      values ($1,'owner','Propietaria',true,'activo',$3,false),($2,'staff','Personal',true,'activo',$3,true),
        (gen_random_uuid(),'auxiliar','Auxiliar',true,'activo',$3,true)`,[owner,staff,legacyHash])
  await sql("insert into public.admin_areas(codigo,nombre,propietario_user_id) values('general','General',$1)",[owner])
  await sql("insert into public.admin_area_members(user_id) values($1)",[staff])
  await sql("insert into public.admin_sessions(admin_user_id,token_hash,expires_at) values($1,$2,now()+interval '1 hour')",
    [owner,hash("old-session").toString("hex")])
  await sql(`insert into auth.users values ($1,'ana@test.invalid',now(),'{"full_name":"Ana"}',null),
      ($2,'juan@test.invalid',now(),'{}',null)`,[user,other])
  await sql("insert into public.biometric_credentials(id,user_id,public_key,counter) values ($1,$2,$3,0),('other',$4,'other',0)",
    [cred,user,cose,other])
  for(const table of ["admin_users","admin_sessions","biometric_credentials","biometric_verified_sessions"]) {
    await sql("alter table public."+table+" enable row level security")
    for(const cmd of ["select","insert","update","delete"]) {
      await sql(`create policy monte_bio_${cmd} on public.${table} as restrictive for ${cmd} to anon,authenticated `+
        (cmd==="insert"?"with check(false)":"using(false)"))
    }
  }
  const audit=readFileSync("supabase/checks/admin_preflight.sql","utf8")
  const snapshots=async()=> (await pool.query(audit)).find(result=>result.rows[0]?.resumen)?.rows
  const before=await snapshots()
  assert.equal(before.length,6)
  const compatibility=readFileSync("supabase/checks/compatibilidad.sql","utf8")
  const report=async()=>{
    const rows=await sql(compatibility)
    const result=prefix=>rows.find(row=>row.control.startsWith(prefix))?.resultado
    assert.equal(result("03 ·"),"obligatorio=t, índice único simple=t")
    assert.equal(result("05 ·"),"1")
    assert.equal(result("06 ·"),"0")
    assert.equal(rows.filter(row=>row.control.startsWith("11 ·") &&
      row.resultado==="activo=t, forzado=f, restrictivas=4, permisivas=0, monte_bio=4").length,4)
    assert.equal(result("12 · FK admin_sessions"),"admin_user_id → public.admin_users.user_id")
    assert.equal(result("12 · FK admin_users"),"ninguna")
    assert.equal(result("12 · FK biometric_credentials"),"user_id → auth.users.id")
    assert.equal(result("12 · FK biometric_verified_sessions"),
      "credential_id → public.biometric_credentials.id, session_id → auth.sessions.id, user_id → auth.users.id")
    assert.equal(result("07 ·"),"true")
    assert.equal(result("08 ·"),"course.enroll, profile.confirm")
    assert.equal(result("09 ·").split(", ").length,11)
    assert(!JSON.stringify(rows).includes(legacyHash))
    assert(!JSON.stringify(rows).includes(owner))
    return result
  }
  const legacy=await report()
  assert.match(legacy("13 · biometric_operation_start"),/execute anon\/auth\/servicio=f\/f\/t$/)
  assert.match(legacy("13 · biometric_profile"),/execute anon\/auth\/servicio=f\/t\/t$/)
  const check = readFileSync("supabase/checks/biometric_preflight.sql","utf8")
  await pool.query(check)
  const rehearsal=await pool.query(rehearsalSQL())
  assert.equal(rehearsal.at(-1).command,"ROLLBACK")
  assert.equal(rehearsal.at(-2).rows.filter(row=>row.resultado==="sin cambios").length,6)
  assert.equal(rehearsal.at(-2).rows.find(row=>row.resultado==="CHECK compatible").filas,"13")
  assert.equal((await one("select to_regnamespace('bio_tx') as schema")).schema,null)
  assert.deepEqual(await snapshots(),before)
  console.log("PASS migration rehearsal, 13 member operation constraints and rollback")
  for (const file of readdirSync("supabase/migrations").filter(name => name.includes("_biometric_")).sort()) {
    await sql(readFileSync("supabase/migrations/" + file,"utf8"))
  }
  await pool.query(check)
  const migrated=await report()
  assert.equal(migrated("01 ·"),"total=3, activas=3, bcrypt=3, cambio pendiente=2, colisiones normalizadas=0")
  assert.match(migrated("13 · biometric_profile"),/execute anon\/auth\/servicio=f\/f\/t$/)
  assert.match(migrated("13 · biometric_business_start"),/definer=t, search_path fijado=t, .*servicio=f\/f\/t$/)
  assert.deepEqual(await snapshots(),before)
  assert.equal((await one("select public.admin_session_state($1) as session",[hash("old-session").toString("hex")])).session,null)
  assert.equal((await one("select count(*) from admin_users")).count,"3")
  assert.equal((await one("select count(*) from bio_tx.links")).count,"0")
  console.log("PASS preflights, migrations, original three local identities, permissions, policies, credentials and legacy session rejection")
  // Solo en esta base de prueba, simular las lecturas de service_role sin dar BYPASSRLS al clúster.
  await sql("create policy fixture_read_credentials on public.biometric_credentials for select to service_role using(true)")
  await sql("create policy fixture_admin_read on public.admin_users for select to service_role using(true)")
  await sql(`
    insert into auth.sessions values ('${session}','${user}'),('${session2}','${user}'),('${session3}','${other}');
    insert into public.biometric_verified_sessions values
      ('${user}','${session}','${cred}',now(),now()+interval '1 hour'),
      ('${user}','${session2}','${cred}',now(),now()+interval '1 hour'),
      ('${other}','${session3}','other',now(),now()+interval '1 hour');
    insert into public.biometric_security(user_id) values ('${user}'),('${other}');
    insert into public.profiles values ('${user}','admin','Ana');
    insert into public.churches values ('${church}','monte');
    insert into public.church_memberships values ('${church}','${user}','active');
    insert into public.courses values ('${course}','Curso','${church}','published','self_enrollment',now());
    insert into public.course_modules values ('${moduleId}','${course}');
    insert into public.course_lessons values ('${lesson}','${moduleId}','published','Lección');
    insert into public.velada_eventos values ('${event}','Velada',now()+interval '1 day');
    insert into public.camp_registrations(id,ticket_id,status,first_name,last_name,is_minor,camp_role,biometric_owner_id,event_start)
      values ('${ticket}','CMS26-TEST','registered','Ana','López',false,'participant','${user}',now()+interval '1 day');
  `)
  const secret = randomBytes(40).toString("hex")
  const env = { ...process.env, PGRST_DB_URI: `postgres://${process.env.PGUSER}:${encodeURIComponent(process.env.PGPASSWORD)}@127.0.0.1:${process.env.PGPORT}/${db}`,
    PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: "0", PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: secret }
  rest = spawn(process.env.POSTGREST_BIN ?? "postgrest",[],{env,windowsHide:true,stdio:"pipe"})
  rest.stderr.on("data", data => {
    const line = data.toString()
    const address = line.match(/API server listening on (127\.0\.0\.1:\d+)/)
    if (address) api = "http://" + address[1]
    if (/error|failed/i.test(line)) console.error(line.replaceAll(process.env.PGPASSWORD,"[redacted]").replaceAll(secret,"[secret]"))
  })
  await delay(700)
  for (let i=0;i<50;i++) {
    if (rest.exitCode !== null) throw Error("PostgREST did not start")
    if (api && await fetch(api).then(r => r.ok).catch(()=>false)) break
    await delay(100)
  }
  const token = role => new SignJWT({ role, sub:user }).setProtectedHeader({alg:"HS256"}).setExpirationTime("10m").sign(Buffer.from(secret))
  const serviceKey = await token("service_role")
  if(process.env.MONTE_SION_CHROME){
    const {testBrowser}=await import("./browser.mjs")
    await testBrowser({api,user,session,secret,serviceKey,cred,privateKey,sql,owner})
    return
  }
  // PostgREST está montado directamente en / para la prueba local.
  admin = createClient(api,serviceKey,{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:(url,options)=>fetch(String(url).replace(api+"/rest/v1",api),options)}})
  for (const role of ["anon","authenticated"]) {
    const headers = { "Content-Type":"application/json" }
    if (role !== "anon") headers.Authorization = "Bearer " + await token(role)
    for (const [route,body] of [
      ["rpc/enroll_in_course",{p_course_id:course}],["rpc/biometric_attempt",{p_user_id:user,p_success:true}],
      ["rpc/biometric_operation_discard",{p_id:randomUUID(),p_user_id:user,p_session_id:session,p_failed:false}],
      ["biometric_operations",{id:randomUUID(),user_id:user,payload:{}}],
      ["rpc/biometric_business_review",{p_user:user,p_session:session,p_admin:null,p_kind:"profile.confirm",p_data:{}}],
      ["rpc/biometric_business_start",{p_user_id:user,p_session_id:session,p_operation:"profile.confirm",p_payload:{},
        p_id:randomUUID(),p_nonce:"n".repeat(43),p_challenge:"c".repeat(43)}],
      ["rpc/biometric_commit_profile_confirmation",{p_user:user,p_session:session,p_admin:null,p_id:randomUUID(),p_challenge:"none",p_credential_id:cred,p_previous_counter:0,p_new_counter:0,p_digest:"none"}],
      ["rpc/velada_crear_registro",{p:{}}],["rpc/get_camp_ticket",{p_ticket_id:"CMS26-TEST"}],
      ["course_enrollments",{user_id:user,course_id:course,status:"active"}],["admin_users",{username:"blocked"}],
      ["biometric_verified_sessions",{session_id:randomUUID(),user_id:user}],["lesson_progress",{user_id:user,lesson_id:lesson}],
    ]) {
      const response = await fetch(api+"/"+route,{method:"POST",headers,body:JSON.stringify(body)})
      assert([401,403,404].includes(response.status),role+" "+route+" "+response.status)
    }
  }
  for (const role of ["anon","authenticated"]) {
    const privileges = await sql(`select c.relname from pg_class c
      where c.relnamespace='public'::regnamespace and c.relkind='r' and
        (has_table_privilege($1,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') or
         has_any_column_privilege($1,c.oid,'UPDATE,INSERT'))`, [role])
    assert.deepEqual(privileges, [])
    const functions = await sql(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and
      p.proname not in ('biometric_session_is_verified','get_camp_ticket') and has_function_privilege($1,p.oid,'execute')`,[role])
    assert.deepEqual(functions, [])
  }
  console.log("PASS REST anon/authenticated and column/function privileges")
  const rawConsume = {p_id:randomUUID(),p_user_id:user,p_session_id:session,p_operation:"profile.confirm",
    p_challenge:"none",p_credential_id:cred,p_previous_counter:0,p_new_counter:0}
  for (const role of ["anon","authenticated","service_role"]) {
    const res = await fetch(api+"/rpc/biometric_operation_consume",{method:"POST",
      headers:{"content-type":"application/json",Authorization:"Bearer "+await token(role)},body:JSON.stringify(rawConsume)})
    assert([401,403,404].includes(res.status),role+" consume "+res.status)
    assert.equal((await one("select has_function_privilege($1,'public.biometric_operation_consume(uuid,uuid,uuid,text,text,text,bigint,bigint)','execute') as can",[role])).can,false)
  }
  const upload=loadServer("lib/storage.ts",{"@/lib/supabase/admin":{createAdminDb:()=>({storage:{from:()=>storage}})}})
  ops = loadServer("lib/biometric/operations.ts", {
    "@/lib/supabase/admin":{createAdminDb:()=>admin},
    "./operation-binding":binding,"@/lib/storage":upload,
    "./config":{BIOMETRIC_CONFIG:{rpID,origin}}, "./session":{requireBiometricSession:async()=>{
      if (!current) throw Error("guest")
      return current
    }},
  })
}
const prepare = (kind,payload={}) => ops.prepareOperation(kind, async()=>({payload}))
const begin = async (kind,payload) => {
  const op=await prepare(kind,payload)
  assert(op.ok,kind+": "+op.message)
  assert.equal(op.options.userVerification,"required")
  assert(!op.claim && !op.publicKey)
  return op
}
const complete = async (kind,payload) => {
  const op=await begin(kind,payload)
  const result=await ops.finishOperation(kind,proof(op))
  assert(result.ok,kind+": "+result.message)
  return result.value
}
const resetLimit = () => sql("update biometric_operations set created_at=now()-interval '2 minutes',expires_at=now()-interval '30 seconds'")

async function testMemberStart() {
  const {data:review,error}=await admin.rpc("biometric_business_review",{
    p_user:user,p_session:session,p_admin:null,p_kind:"profile.confirm",p_data:{},
  })
  assert.ifError(error)
  assert.equal(review.ok,true)
  const args={p_user_id:user,p_session_id:session,p_id:randomUUID(),p_operation:"profile.confirm",
    p_payload:{data:{},adminSession:null,revision:review.revision},p_nonce:"n".repeat(43),p_challenge:"c".repeat(43)}
  for(const change of [
    {p_operation:"admin.profile"},{p_operation:"attendance.confirm"},{p_operation:null},
    {p_user_id:other},{p_session_id:session3},{p_nonce:"short"},{p_challenge:null},
    {p_payload:null},{p_payload:1},{p_payload:{...args.p_payload,adminSession:randomUUID()}},
    {p_payload:{...args.p_payload,revision:"a".repeat(64)}},
    {p_payload:{...args.p_payload,unexpected:true}},
    {p_operation:"profile.update",p_payload:{...args.p_payload,data:{name:"Otro"}}},
  ]) {
    const result=await admin.rpc("biometric_business_start",{...args,...change})
    assert.ifError(result.error)
    assert.equal(result.data,false)
  }
  const client=await pool.connect()
  try {
    await client.query("begin")
    await client.query("set local fixture.reject_start='on'")
    const denied=await client.query("select public.biometric_business_start($1,$2,$3,$4,$5,$6,$7) as started",
      [args.p_id,user,session,args.p_operation,args.p_payload,args.p_nonce,args.p_challenge])
    assert.equal(denied.rows[0].started,false)
    assert.equal((await client.query("select from public.biometric_operations")).rowCount,0)
  } finally {
    await client.query("rollback")
    client.release()
  }
  console.log("PASS member start rejects invalid identity, operation, data, revision and legacy denial")
}

async function run() {
  await testMemberStart()
  const original=current
  current=null
  assert.equal((await prepare("profile.confirm")).ok,false)
  current=original
  assert.equal((await ops.finishOperation("profile.confirm",{})).ok,false)
  const op=await begin("profile.update",{name:"Ana María"})
  const signed=proof(op)
  current={user:{id:other},sessionId:session3}
  assert.equal((await ops.finishOperation("profile.update",signed)).ok,false)
  current={...original,sessionId:session2}
  assert.equal((await ops.finishOperation("profile.update",signed)).ok,false)
  current=original
  assert.equal((await ops.finishOperation("course.enroll",signed)).ok,false)
  const stored=await one("select * from biometric_operations where id=$1",[op.id])
  assert.equal(stored.challenge,op.options.challenge)
  assert.equal(Buffer.from(stored.nonce,"base64url").length,32)
  assert.equal(Buffer.from(stored.challenge,"base64url").length,32)
  assert.equal(binding.canonicalJSON({z:[1,{y:1,a:2}],a:"é"}),'{"a":"é","z":[1,{"a":2,"y":1}]}')
  const results=await Promise.all([1,2].map(()=>ops.finishOperation("profile.update",{...signed,name:"Cambio"})))
  assert.equal(results.filter(r=>r.ok).length,1,JSON.stringify(results))
  assert.equal((await one("select display_name from bio_tx.personal")).display_name,"Ana María")
  assert.equal((await ops.finishOperation("profile.update",signed)).ok,false)
  assert.equal((await one("select count(*) from biometric_operations where state='consumed'")).count,"1")
  console.log("PASS session, account, payload, action type, signed assertion, concurrent commit and replay")

  const newer=await begin("profile.confirm")
  const superseding=await begin("profile.update",{name:"Reemplazo"})
  assert.equal((await ops.finishOperation("profile.confirm",proof(newer))).ok,false)
  assert((await ops.cancelOperation(superseding.id)).ok)
  assert.equal((await ops.finishOperation("profile.update",proof(superseding))).ok,false)
  const dismissed=await begin("profile.confirm")
  for(let i=0;i<2;i++) assert.equal((await ops.cancelOperation(dismissed.id,"denied")).ok,false)
  assert.equal((await one("select failed_attempts from biometric_security where user_id=$1",[user])).failed_attempts,1)
  assert.equal((await ops.finishOperation("profile.confirm",proof(dismissed))).ok,false)
  const expired=await begin("profile.confirm")
  // Control del tiempo en la base desechable sin esperar 90 segundos.
  await sql("update biometric_operations set created_at=now()-interval '100 seconds',expires_at=now()-interval '10 seconds' where id=$1",[expired.id])
  assert.equal((await ops.finishOperation("profile.confirm",proof(expired))).ok,false)
  const changed=await begin("profile.update",{name:"Inicial"})
  await sql("update biometric_operations set payload=jsonb_set(payload,'{data,name}',to_jsonb('Cambio'::text)) where id=$1",[changed.id])
  assert.equal((await ops.finishOperation("profile.update",proof(changed))).ok,false)
  console.log("PASS replacement, cancellation, expiry and payload integrity")
  await resetLimit()
  const enrollment={id:course,church:"monte"}
  const denied=await begin("course.enroll",enrollment)
  await sql("update public.church_memberships set status='inactive'")
  assert.equal((await ops.finishOperation("course.enroll",proof(denied))).ok,false)
  await sql("update public.church_memberships set status='active'")
  await complete("course.enroll",enrollment)
  assert.equal((await prepare("course.enroll",enrollment)).ok,false)
  await complete("lesson.complete",{id:lesson})
  await complete("course.cancel",enrollment)
  assert.equal((await one("select status from course_enrollments")).status,"cancelled")
  console.log("PASS membership revoked, enrollment, duplicate, progress and cancellation")
  await resetLimit()
  const signup=nombres=>complete("velada.register",{menor:false,datos:{evento_id:event,nombres,consentimiento_privacidad:true,consentimiento_participacion:true}})
  await sql("insert into velada_registros(evento_id,folio) values($1,'guest')",[event])
  assert.equal((await signup("member")).folio,"local-member")
  const guest=await one("select id from velada_registros where folio='guest'")
  const member=await one("select id from velada_registros where folio='local-member'")
  assert.equal((await prepare("velada.cancel",guest)).ok,false)
  await complete("velada.cancel",member)
  const next = await one("select gen_random_uuid() as id")
  await complete("camp.register",{registration:{...next,ticket_id:"CMS26-NEXT",first_name:"Eva",last_name:"Ríos",terms_accepted:true,
    is_minor:false,event_start:new Date(Date.now()+86400000).toISOString()}})
  assert.equal((await complete("camp.ticket",{ticket:"CMS26-NEXT"})).firstName,"Eva")
  await complete("camp.cancel",next)
  assert.equal((await prepare("camp.ticket",{ticket:"CMS26-NEXT"})).ok,false)
  assert.equal((await prepare("camp.checkin",{ticket:"CMS26-NEXT"})).ok,false)
  await signup("late")
  const late = await one("select id from velada_registros where folio='local-late'")
  const cancellation = await begin("velada.cancel",late)
  await sql("update velada_eventos set inicio=now()-interval '10 seconds'")
  assert.equal((await ops.finishOperation("velada.cancel",proof(cancellation))).ok,false)
  const profile = await one("select public.biometric_member_profile($1,$2) as data",[user,session])
  assert.equal(profile.data.confirmed,true)
  assert.equal(profile.data.registrations.length,1)
  await complete("attendance.read",{event:"Cielos"})
  await complete("camp.checkin",{ticket:"CMS26-TEST"})
  assert.equal((await prepare("camp.cancel",{id:ticket})).ok,false)
  await complete("route.save",{lat:17,lng:-96,accuracy:200})
  assert.equal((await one("select user_id from rutas_iglesia")).user_id,user)
  console.log("PASS route, authorized registrations, ownership, attendance and check-in")

  await resetLimit()
  await testAdmin({loadServer,sql,one,owner,staff,admin,cred,cose,registrationProof,proof,origin,rpID,binding,ops,storage,hash})
  assert.equal(uploads,1)
  await resetLimit()
  const a=await begin("profile.confirm")
  const b=await begin("profile.update",{name:"Ana"})
  const forged={...proof(a),id:b.id}
  assert.equal((await ops.finishOperation("profile.update",forged)).ok,false)
  const changedEmail=await begin("profile.confirm")
  await sql("update auth.users set email='changed@test.invalid' where id=$1",[user])
  assert.equal((await ops.finishOperation("profile.confirm",proof(changedEmail))).ok,false)
  const revoked=await begin("profile.confirm")
  await sql("delete from biometric_verified_sessions where session_id=$1",[session])
  assert.equal((await ops.finishOperation("profile.confirm",proof(revoked))).ok,false)
  await sql("insert into biometric_verified_sessions values($1,$2,$3,now(),now()+interval '1 hour')",[user,session,cred])
  console.log("PASS mismatched signature, changed server data and session invalidation")
  await resetLimit()
  for(let n=0;n<11;n++) await begin("profile.confirm")
  const last=await Promise.all([prepare("profile.confirm"),prepare("profile.update",{name:"Ana"})])
  assert.equal(last.filter(result=>result.ok).length,1)
  assert.equal((await one("select count(*) from biometric_operations where session_id=$1 and state='pending'",[session])).count,"1")
  assert((await prepare("profile.confirm")).retryAfter>0)
  current={...original,sessionId:session2}
  assert((await prepare("profile.update",{name:"Ana"})).retryAfter>0)
  current=original
  await resetLimit()
  const positive=await begin("profile.confirm")
  assert((await ops.finishOperation("profile.confirm",proof(positive,{count:1}))).ok)
  for(const overrides of [{rpID:"wrong.invalid",count:2},{flags:1,count:2},{origin:"https://other.invalid",count:2}]) {
    const invalid=await begin("profile.confirm")
    assert.equal((await ops.finishOperation("profile.confirm",proof(invalid,overrides))).ok,false)
  }
  const lock=await prepare("profile.confirm")
  assert(lock.retryAfter>=58 && lock.retryAfter<=60)
  assert.equal((await one("select counter from biometric_credentials where id=$1",[cred])).counter,"1")
  console.log("PASS rate limit, counter, RP ID, UV, origin, three failures and persisted lock")
}

try {
  await setup()
  if(!process.env.MONTE_SION_CHROME){
    await run()
    await testAuth({ loadServer, user, session, cred, cose, proof, registrationProof, rpID, origin })
  }
} finally {
  rest?.kill()
  await pool.end()
  await parent.query("drop database if exists " + db + " with (force)")
  await parent.end()
}
