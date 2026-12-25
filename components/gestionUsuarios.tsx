"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import AdminConfirmButton from "./admin-confirm-button";
import {UserPlus,ShieldAlert,KeyRound,Lock,Unlock,Trash2,Clock} from "lucide-react";
type Usuario={user_id:string;username:string;nombre:string;activo:boolean;estado_cuenta:string;avatar_url:string|null};
type Area={id:string;nombre:string;propietario_user_id:string|null};
export default function GestionUsuarios({usuarios,areas,yo}:{usuarios:Usuario[];areas:Area[];yo:string}){
 const router=useRouter();const [pending,setPending]=useState(false);
 const [msg,setMsg]=useState("");const [clave,setClave]=useState("");
 const [operacion,setOperacion]=useState<{id:string;op:string}|null>(null);
 const input="w-full rounded-xl border border-white/10 bg-[#202020] px-4 py-3 text-sm text-white outline-none focus:border-[#F5BE52]";
 const saved=(temporary:string|null,message:string)=>{
  setMsg(message);setClave(temporary??"");setOperacion(null);router.refresh()
 }
 return <section className="space-y-6">
  <div className="rounded-2xl border border-white/10 bg-[#141414] p-5">
   <h3 className="mb-4 flex items-center gap-2 font-bold"><UserPlus size={18} className="text-[#F5BE52]"/> Crear administrador</h3>
   <form onSubmit={(e)=>e.preventDefault()} className="grid gap-3 md:grid-cols-3">
    <input name="nombre" placeholder="Nombre completo" minLength={2} required className={input}/>
    <input name="username" placeholder="usuario.montesion" minLength={3} required autoCapitalize="none" className={input}/>
    <input name="email" placeholder="Correo opcional" type="email" maxLength={254} className={input}/>
    <p className="text-sm text-neutral-400">Se generará una contraseña temporal que deberá cambiarse al entrar.</p>
    <AdminConfirmButton operation="admin.create" label="Crear cuenta" onBusy={setPending} onSuccess={saved}/>
   </form>
  </div>
  {msg&&<p role="status" className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm">{msg}</p>}
  {clave&&<div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"><button type="button" onClick={()=>setClave("")} className="float-right text-xs underline">Ocultar clave</button><p className="text-sm font-bold text-amber-300">Clave temporal o código de activación (se muestra una sola vez)</p><code className="mt-2 block break-all rounded-lg bg-black/40 p-3 text-sm">{clave}</code><p className="mt-2 text-xs text-neutral-400">Compártela por un canal seguro después de verificar la identidad del titular.</p></div>}
  <div className="space-y-3">{usuarios.map(u=>{
   const propietario=areas.filter(a=>a.propietario_user_id===u.user_id);
   return <article key={u.user_id} className="rounded-2xl border border-white/10 bg-[#141414] p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-bold">{u.nombre} {u.user_id===yo&&<span className="text-xs text-[#F5BE52]">(Tú)</span>}</p><p className="text-xs text-neutral-400">@{u.username} · {u.activo?u.estado_cuenta:"Desactivado"}</p>{propietario.map(a=><p key={a.id} className="text-xs text-[#F5BE52]">Propietario: {a.nombre}</p>)}</div>
    {u.user_id!==yo&&<div className="flex flex-wrap gap-2">{[{op:"suspender",icon:Clock,label:"Suspender"},{op:"bloquear",icon:Lock,label:"Bloquear"},{op:"activar",icon:Unlock,label:"Activar"},{op:"restablecer",icon:KeyRound,label:"Restablecer clave"},{op:"eliminar",icon:Trash2,label:"Eliminar"}].map(x=><button key={x.op} type="button" disabled={pending} onClick={()=>{setOperacion({id:u.user_id,op:x.op});setMsg("");setClave("");}} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:border-[#F5BE52]/50"><x.icon size={13} className="mr-1 inline"/>{x.label}</button>)}</div>}
    </div>
    {u.user_id!==yo && <details className="mt-3 text-sm">
      <summary className="cursor-pointer">Dispositivos y vinculación opcional</summary>
      <p className="my-3 text-neutral-300">Verifica la identidad antes de entregar un código de activación. Solo funciona sin dispositivos activos.</p>
      <form className="flex flex-wrap gap-2" onSubmit={e=>e.preventDefault()}>
        <input type="hidden" name="user_id" value={u.user_id}/>
        <AdminConfirmButton operation="admin.activate" label="Generar código de activación" onSuccess={saved}/>
        <AdminConfirmButton operation="admin.revoke_all" label="Revocar dispositivos y sesiones" className="border border-red-400 text-red-300" onSuccess={saved}/>
      </form>
      <p className="mt-5 font-medium">Vínculo opcional con una cuenta de miembro. No da acceso administrativo.</p>
      <p className="my-3 text-neutral-300">Verifica la identidad del administrador y el correo confirmado de la cuenta de miembro antes de aprobar.</p>
      <form className="space-y-3" onSubmit={(e)=>e.preventDefault()}>
        <input type="hidden" name="user_id" value={u.user_id}/>
        <input type="email" name="email" required aria-label="Correo confirmado de Supabase" placeholder="Correo confirmado" className={input}/>
        <AdminConfirmButton operation="admin.link" label="Aprobar vínculo" onSuccess={saved}/>
      </form>
      <form className="mt-2" onSubmit={(e)=>e.preventDefault()}>
        <input type="hidden" name="user_id" value={u.user_id}/>
        <AdminConfirmButton operation="admin.unlink" label="Revocar vínculo" className="border border-red-400 text-red-300" onSuccess={saved}/>
      </form>
    </details>}
    {operacion?.id===u.user_id&&<form className="mt-4 space-y-3 rounded-xl border border-[#F5BE52]/20 bg-black/20 p-4" onSubmit={(e)=>e.preventDefault()}>
     <input type="hidden" name="user_id" value={u.user_id}/><input type="hidden" name="operacion" value={operacion.op}/>
     <p className="flex items-center gap-2 text-sm font-semibold"><ShieldAlert size={16} className="text-[#F5BE52]"/> Confirmar: {operacion.op} · @{u.username}</p>
     {operacion.op==="suspender"&&<label className="block text-xs text-neutral-300">Suspender hasta <input name="hasta" type="datetime-local" required className={`${input} mt-2`}/></label>}
     {["suspender","bloquear"].includes(operacion.op)&&<textarea name="motivo" maxLength={500} required placeholder="Motivo administrativo" className={input}/>}
     {operacion.op==="eliminar"&&<p className="text-xs text-red-300">Esta acción desactiva la cuenta, anonimiza el perfil y cierra sus sesiones. Si posee un ministerio o asignaciones, primero deben transferirse o retirarse.</p>}
     <div className="flex gap-2"><AdminConfirmButton operation="admin.manage" label="Confirmar operación" onBusy={setPending} onSuccess={saved}/><button type="button" onClick={()=>setOperacion(null)} className="rounded-xl border border-white/10 px-4 py-2 text-sm">Cancelar</button></div>
    </form>}
   </article>;
  })}</div>
 </section>;
}
