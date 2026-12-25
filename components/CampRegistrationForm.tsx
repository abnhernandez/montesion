"use client";

import {
  useEffect,
  useRef,
  useState,
  startTransition,
  type ChangeEvent,
  type PointerEvent,
} from "react";
import BiometricConfirmButton from "./biometric-confirm-button";
import CampTicketCard from "@/components/CampTicketCard";
import { CAMP_EVENT } from "@/lib/constants";
import {
  prepareCampRegistration,
  finishCampRegistration,
  type CampRegistrationResponse,
} from "@/lib/camp-actions";
import { guardianRelationships } from "@/lib/types";
import { getAgeAtCamp } from "@/lib/utils";

const initialState: CampRegistrationResponse | null = null;
const draftStorageKey = "camp-registration-draft:v1";
const draftMaxAgeMs = 30 * 24 * 60 * 60 * 1000;

const inputClassName =
  "mt-2 w-full rounded-2xl border border-white/10 bg-[#08110b] px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-[#d9b65d]/60";

function GuardianSignature() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState("");

  function getPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const bounds = canvas?.getBoundingClientRect();

    if (!canvas || !bounds) {
      return null;
    }

    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
    };
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const point = getPoint(event);
    const context = canvas?.getContext("2d");

    if (!canvas || !point || !context) {
      return;
    }

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(point.x, point.y);
    isDrawing.current = true;
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    const point = getPoint(event);
    const context = canvasRef.current?.getContext("2d");

    if (!isDrawing.current || !point || !context) {
      return;
    }

    context.lineWidth = 3;
    context.lineCap = "round";
    context.strokeStyle = "#102116";
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function finishDrawing() {
    isDrawing.current = false;
    const canvas = canvasRef.current;

    if (canvas) {
      setSignatureDataUrl(canvas.toDataURL("image/png"));
    }
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (canvas && context) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }

    setSignatureDataUrl("");
  }

  return (
    <div>
      <p className="text-sm font-medium text-white/80">
        Firma del padre, madre o tutor
      </p>
      <canvas
        ref={canvasRef}
        width={600}
        height={180}
        aria-label="Firma del padre, madre o tutor"
        className="mt-2 h-36 w-full touch-none rounded-2xl bg-white"
        onPointerDown={startDrawing}
        onPointerMove={draw}
        onPointerUp={finishDrawing}
        onPointerCancel={finishDrawing}
      />
      <input
        type="hidden"
        name="guardianSignatureDataUrl"
        value={signatureDataUrl}
      />
      <button
        type="button"
        onClick={clearSignature}
        className="mt-2 text-xs font-medium text-[#f0cf79] underline underline-offset-4"
      >
        Borrar firma
      </button>
    </div>
  );
}

export default function CampRegistrationForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [response, setResponse] = useState<CampRegistrationResponse | null>(initialState);
  const [pending, setPending] = useState(false);
  const [birthDate, setBirthDate] = useState("");
  const ageAtCamp = birthDate ? getAgeAtCamp(birthDate) : null;
  const isMinor = ageAtCamp !== null && ageAtCamp >= 0 && ageAtCamp < 18;
  const [draftValues, setDraftValues] = useState<Record<string, string> | null>(
    null
  );
  const [draftReady, setDraftReady] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const [signatureKey, setSignatureKey] = useState(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftStorageKey);

      if (saved) {
        const parsed: unknown = JSON.parse(saved);

        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "savedAt" in parsed &&
          typeof parsed.savedAt === "number" &&
          "values" in parsed &&
          typeof parsed.values === "object" &&
          parsed.values !== null &&
          parsed.savedAt + draftMaxAgeMs > Date.now()
        ) {
          const values = Object.fromEntries(
            Object.entries(parsed.values).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string"
            )
          );
          startTransition(() => {
            setBirthDate(values.birthDate ?? "");
            setDraftValues(values);
            setDraftNotice(
              "Recuperamos el progreso guardado en este dispositivo."
            );
          });
        } else {
          localStorage.removeItem(draftStorageKey);
        }
      }
    } catch {
      startTransition(() => {
        setDraftNotice("No pudimos recuperar el progreso guardado.");
      });
    } finally {
      startTransition(() => {
        setDraftReady(true);
      });
    }
  }, []);

  useEffect(() => {
    if (!draftValues || !formRef.current) {
      return;
    }

    for (const [name, value] of Object.entries(draftValues)) {
      const control = formRef.current.elements.namedItem(name);

      if (control instanceof HTMLInputElement && control.type !== "file") {
        if (control.type !== "checkbox") {
          control.value = value;
        }
      } else if (
        control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement
      ) {
        control.value = value;
      }
    }

    startTransition(() => {
      setDraftValues(null);
    });
  }, [draftValues, isMinor]);

  useEffect(() => {
    if (!response?.success) {
      return;
    }

    try {
      localStorage.removeItem(draftStorageKey);
      startTransition(() => {
        setDraftNotice("");
      });
    } catch (error) {
      console.error("No se pudo borrar el borrador tras el registro:", error);
      startTransition(() => {
        setDraftNotice(
          "El registro se completó, pero no se pudo borrar el borrador local."
        );
      });
    }
  }, [response]);

  function saveDraft(event: ChangeEvent<HTMLFormElement>) {
    const values: Record<string, string> = {};

    for (const [name, value] of new FormData(event.currentTarget).entries()) {
      if (
        typeof value === "string" &&
        name !== "termsAccepted" &&
        name !== "guardianSignatureDataUrl"
      ) {
        values[name] = value;
      }
    }

    try {
      localStorage.setItem(
        draftStorageKey,
        JSON.stringify({ savedAt: Date.now(), values })
      );
      setDraftNotice("Progreso guardado automáticamente en este dispositivo.");
    } catch {
      setDraftNotice("No pudimos guardar el progreso en este dispositivo.");
    }
  }

  function clearDraft() {
    try {
      localStorage.removeItem(draftStorageKey);
      formRef.current?.reset();
      setBirthDate("");
      setDraftValues(null);
      setSignatureKey((key) => key + 1);
      setDraftNotice("Progreso borrado.");
    } catch {
      setDraftNotice("No pudimos borrar el progreso guardado.");
    }
  }

  if (response?.success) {
    return (
      <div className="space-y-4">
        {draftNotice ? (
          <p role="status" className="text-sm text-amber-100">
            {draftNotice}
          </p>
        ) : null}
        <p
          role="status"
          className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-5 py-4 text-sm text-emerald-100"
        >
          Tu registro fue confirmado. Guarda tu ticket para presentarlo al
          ingresar.
          {response.emailStatus === "sent"
            ? " También enviamos una copia a tu correo."
            : ""}
        </p>
        <CampTicketCard ticket={response.ticket} />
      </div>
    );
  }

  const issues =
    response && !response.success ? response.issues ?? {} : {};

  return (
    <form
      ref={formRef}
      onSubmit={event => event.preventDefault()}
      onChange={saveDraft}
      className="space-y-6"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-white/80">
          Nombre
          <input
            name="firstName"
            autoComplete="given-name"
            required
            minLength={2}
            className={inputClassName}
            placeholder="Tu nombre"
            aria-invalid={Boolean(issues.firstName)}
          />
          {issues.firstName ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.firstName}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          Fecha de nacimiento
          <input
            name="birthDate"
            type="date"
            required
            max={CAMP_EVENT.dateRangeIso.startsAt.slice(0, 10)}
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            className={inputClassName}
            aria-invalid={Boolean(issues.birthDate)}
          />
          {issues.birthDate ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.birthDate}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          Apellidos
          <input
            name="lastName"
            autoComplete="family-name"
            required
            minLength={2}
            className={inputClassName}
            placeholder="Tus apellidos"
            aria-invalid={Boolean(issues.lastName)}
          />
          {issues.lastName ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.lastName}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          Iglesia o comunidad
          <input
            name="churchName"
            required
            minLength={3}
            className={inputClassName}
            placeholder="Nombre de tu iglesia"
            aria-invalid={Boolean(issues.churchName)}
          />
          {issues.churchName ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.churchName}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          Teléfono
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            required
            maxLength={14}
            className={inputClassName}
            placeholder="951 123 4567"
            aria-invalid={Boolean(issues.phone)}
          />
          {issues.phone ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.phone}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          CURP <span className="font-normal text-white/45">(opcional)</span>
          <input
            name="curp"
            autoCapitalize="characters"
            maxLength={18}
            className={inputClassName}
            placeholder="CURP"
            aria-invalid={Boolean(issues.curp)}
          />
          {issues.curp ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.curp}
            </span>
          ) : null}
        </label>

        <label className="text-sm font-medium text-white/80">
          Participación
          <select name="campRole" required defaultValue="participant" className={inputClassName}>
            <option value="participant">Participante</option>
            <option value="leader">Líder</option>
            <option value="server">Servidor</option>
            <option value="guest">Invitado</option>
          </select>
        </label>

        <label className="text-sm font-medium text-white/80">
          ¿Confirmas tu asistencia?
          <select
            name="attendanceConfirmation"
            required
            defaultValue="yes"
            className={inputClassName}
          >
            <option value="yes">Sí</option>
            <option value="maybe">Aún no estoy seguro/a</option>
          </select>
        </label>

        <label className="text-sm font-medium text-white/80">
          ¿Necesitas transporte?
          <select name="needsTransport" required defaultValue="false" className={inputClassName}>
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </label>

        <label className="text-sm font-medium text-white/80">
          ¿Te interesa bautizarte?
          <select
            name="interestedInBaptism"
            required
            defaultValue="false"
            className={inputClassName}
          >
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </label>

        <label className="text-sm font-medium text-white/80 sm:col-span-2">
          ¿Tienes alergias?
          <select name="hasAllergies" required defaultValue="false" className={inputClassName}>
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        </label>
        <label className="text-sm font-medium text-white/80 sm:col-span-2">
          Si respondiste que sí, indica cuáles
          <textarea
            name="allergiesDetails"
            rows={2}
            className={inputClassName}
            placeholder="Describe tus alergias o escribe «No aplica»"
          />
        </label>
      </div>

      <input type="hidden" name="emergencyName" value="No especificado" />
      <input type="hidden" name="emergencyPhone" value="0000000000" />
      <input type="hidden" name="emergencyRelationship" value="Familiar" />
      <input type="hidden" name="emergencyAddress" value="No especificada" />
      {isMinor ? (
        <fieldset className="space-y-5 rounded-3xl border border-[#d9b65d]/20 bg-white/[0.025] p-5 sm:p-6">
          <legend className="px-2 text-lg font-semibold text-white">
            Datos del padre, madre o tutor
          </legend>
          <p className="text-sm leading-relaxed text-white/60">
            Como el asistente será menor de edad durante el campamento, se
            requiere la información del tutor, su firma y una identificación
            oficial (máximo 5 MB).
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium text-white/80">
              Nombre completo del tutor
              <input
                name="guardianName"
                required
                minLength={2}
                className={inputClassName}
                aria-invalid={Boolean(issues.guardianName)}
              />
              {issues.guardianName ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianName}
                </span>
              ) : null}
            </label>
            <label className="text-sm font-medium text-white/80">
              Parentesco
              <select
                name="guardianRelationship"
                required
                defaultValue=""
                className={inputClassName}
                aria-invalid={Boolean(issues.guardianRelationship)}
              >
                <option value="" disabled>
                  Selecciona una opción
                </option>
                {guardianRelationships.map((relationship) => (
                  <option key={relationship} value={relationship}>
                    {relationship}
                  </option>
                ))}
              </select>
              {issues.guardianRelationship ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianRelationship}
                </span>
              ) : null}
            </label>
            <label className="text-sm font-medium text-white/80">
              Teléfono del tutor
              <input
                name="guardianPhone"
                type="tel"
                required
                inputMode="tel"
                maxLength={14}
                className={inputClassName}
                aria-invalid={Boolean(issues.guardianPhone)}
              />
              {issues.guardianPhone ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianPhone}
                </span>
              ) : null}
            </label>
            <label className="text-sm font-medium text-white/80">
              Correo del tutor
              <input
                name="guardianEmail"
                type="email"
                required
                autoComplete="email"
                className={inputClassName}
                aria-invalid={Boolean(issues.guardianEmail)}
              />
              {issues.guardianEmail ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianEmail}
                </span>
              ) : null}
            </label>
            <label className="text-sm font-medium text-white/80 sm:col-span-2">
              CURP del tutor{" "}
              <span className="font-normal text-white/45">(opcional)</span>
              <input
                name="guardianCurp"
                maxLength={18}
                autoCapitalize="characters"
                className={inputClassName}
              />
            </label>
            <label className="text-sm font-medium text-white/80 sm:col-span-2">
              Identificación oficial del tutor
              <input
                name="guardianIdFile"
                type="file"
                accept="image/*,application/pdf"
                required
                className={`${inputClassName} file:mr-3 file:rounded-full file:border-0 file:bg-[#d9b65d] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#102116]`}
                aria-invalid={Boolean(issues.guardianIdFile)}
              />
              {issues.guardianIdFile ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianIdFile}
                </span>
              ) : null}
            </label>
            <div className="sm:col-span-2">
              <GuardianSignature key={signatureKey} />
              {issues.guardianSignatureDataUrl ? (
                <span className="mt-1 block text-xs text-rose-300">
                  {issues.guardianSignatureDataUrl}
                </span>
              ) : null}
            </div>
          </div>
        </fieldset>
      ) : (
        <>
          <input type="hidden" name="guardianName" value="" />
          <input type="hidden" name="guardianRelationship" value="" />
          <input type="hidden" name="guardianCurp" value="" />
          <input type="hidden" name="guardianPhone" value="" />
          <input type="hidden" name="guardianEmail" value="" />
          <input type="hidden" name="guardianSignatureDataUrl" value="" />
        </>
      )}

      <label className="flex items-start gap-3 text-sm leading-relaxed text-white/65">
        <input
          type="checkbox"
          name="termsAccepted"
          value="true"
          required
          className="mt-1 h-4 w-4 accent-[#d9b65d]"
          aria-invalid={Boolean(issues.termsAccepted)}
        />
        <span>
          Confirmo que la información es correcta y acepto las condiciones del
          registro.
          {issues.termsAccepted ? (
            <span className="mt-1 block text-xs text-rose-300">
              {issues.termsAccepted}
            </span>
          ) : null}
        </span>
      </label>

      {response && !response.success ? (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100"
        >
          {response.message}
        </p>
      ) : null}

      <div className="flex flex-col-reverse items-center justify-between gap-4 sm:flex-row">
        <div className="text-center text-xs text-white/50 sm:text-left">
          {draftNotice ? <p role="status">{draftNotice}</p> : null}
          <p>
            Se guarda por 30 días. Por seguridad, el archivo y la firma deben
            adjuntarse de nuevo si recargas.
          </p>
        </div>
        <div className="flex w-full shrink-0 items-center justify-between gap-4 sm:w-auto">
          <button
            type="button"
            onClick={clearDraft}
            className="text-sm font-medium text-rose-200 underline underline-offset-4 transition hover:text-rose-100"
          >
            Borrar progreso
          </button>
          <BiometricConfirmButton
            label="Continuar"
            disabled={pending || !draftReady}
            onBusy={setPending}
            prepare={async () => {
              const form = formRef.current
              if (!form?.reportValidity()) return {ok: false, message:"Revisa los campos obligatorios."}
              const result = await prepareCampRegistration(new FormData(form))
              setResponse(result.ok ? null : {success:false, message:result.message, issues:result.issues})
              return result
            }}
            finish={finishCampRegistration}
            onSuccess={setResponse}
            className="rounded-full bg-[#d9b65d] px-6 py-4 text-sm font-semibold text-[#102116]"
          />
        </div>
      </div>
    </form>
  );
}
