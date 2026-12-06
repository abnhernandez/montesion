import { z } from "zod";
import { guardianIdMaxFileSize } from "@/lib/constants";
import {
  campAttendanceOptions,
  campRoles,
  guardianRelationships,
  type CampRegistrationFormValues,
} from "@/lib/types";
import {
  isValidMexicanPhone,
  getAgeAtCamp,
  validateMexicanCurp,
} from "@/lib/utils";
import { CAMP_EVENT } from "@/lib/constants";

const isFileValue = (value: unknown): value is File =>
  typeof File !== "undefined" && value instanceof File;

const fileSchema = z.custom<File | null>(
  (value) => value === null || value === undefined || isFileValue(value),
  {
    message: "Adjunta una identificacion oficial.",
  }
);

export const campRegistrationSchema: z.ZodType<CampRegistrationFormValues> = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, "Ingresa el nombre del asistente."),
    lastName: z
      .string()
      .trim()
      .min(2, "Ingresa los apellidos del asistente."),
    birthDate: z.string().refine(
      (value) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return false;
        }

        const date = new Date(`${value}T00:00:00.000Z`);
        return (
          !Number.isNaN(date.getTime()) &&
          date.toISOString().slice(0, 10) === value &&
          date <= new Date(CAMP_EVENT.dateRangeIso.startsAt)
        );
      },
      "Ingresa una fecha de nacimiento válida anterior al campamento."
    ),
    curp: z.string().trim(),
    attendanceConfirmation: z.enum(campAttendanceOptions),
    needsTransport: z.union([z.boolean(), z.null()]),
    interestedInBaptism: z.union([z.boolean(), z.null()]),
    churchName: z
      .string()
      .trim()
      .min(3, "Indica la iglesia o comunidad del asistente."),
    campRole: z.enum(campRoles),
    hasAllergies: z.union([z.boolean(), z.null()]),
    allergiesDetails: z.string().trim(),
    phone: z
      .string()
      .trim()
      .refine(isValidMexicanPhone, "Ingresa un telefono mexicano de 10 digitos."),
    emergencyName: z.string().trim(),
    emergencyPhone: z.string().trim(),
    emergencyRelationship: z.string().trim(),
    emergencyAddress: z.string().trim(),
    guardianName: z.string().trim(),
    guardianRelationship: z.union([
      z.literal(""),
      z.enum(guardianRelationships),
    ]),
    guardianCurp: z.string().trim(),
    guardianPhone: z.string().trim(),
    guardianEmail: z.string().trim(),
    guardianSignatureDataUrl: z.string(),
    guardianIdFile: fileSchema,
    termsAccepted: z.boolean(),
  })
  .superRefine((data, context) => {
    const attendsCamp = data.attendanceConfirmation !== "no";
    const isMinor = getAgeAtCamp(data.birthDate) < 18;

    if (attendsCamp && data.needsTransport === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["needsTransport"],
        message: "Indica si necesitas transporte.",
      });
    }

    if (attendsCamp && data.interestedInBaptism === null) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["interestedInBaptism"],
        message: "Indica si te interesa bautizarte.",
      });
    }

    if (data.curp && !validateMexicanCurp(data.curp)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["curp"],
        message: "Si capturas CURP, debe ser valida.",
      });
    }

    if (isMinor) {
      if (data.guardianName.trim().length < 2) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianName"],
          message: "Ingresa el nombre del padre, madre o tutor legal.",
        });
      }

      if (!data.guardianRelationship) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianRelationship"],
          message: "Selecciona el parentesco del tutor.",
        });
      }

      if (!isValidMexicanPhone(data.guardianPhone)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianPhone"],
          message: "Ingresa un teléfono mexicano válido del tutor.",
        });
      }

      if (!z.string().email().safeParse(data.guardianEmail).success) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianEmail"],
          message: "Ingresa un correo válido del tutor.",
        });
      }

      if (!data.guardianSignatureDataUrl.startsWith("data:image/png;base64,")) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianSignatureDataUrl"],
          message: "El tutor debe firmar la responsiva.",
        });
      }

      if (!isFileValue(data.guardianIdFile) || data.guardianIdFile.size === 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardianIdFile"],
          message: "Adjunta una identificación oficial del tutor.",
        });
      }
    }

    if (!data.termsAccepted) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["termsAccepted"],
        message: "Debes aceptar los terminos para completar el registro.",
      });
    }

    if (isFileValue(data.guardianIdFile) && data.guardianIdFile.size > guardianIdMaxFileSize) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["guardianIdFile"],
        message: "La identificacion no puede exceder 5 MB.",
      });
    }
  });

export const formSchema = campRegistrationSchema;

export function parseCampRegistrationFormData(
  formData: FormData
): CampRegistrationFormValues {
  const getString = (key: keyof CampRegistrationFormValues) =>
    String(formData.get(key) ?? "");

  const guardianId = formData.get("guardianIdFile");

  return {
    firstName: getString("firstName"),
    lastName: getString("lastName"),
    birthDate: getString("birthDate"),
    curp: getString("curp"),
    attendanceConfirmation: getString(
      "attendanceConfirmation"
    ) as CampRegistrationFormValues["attendanceConfirmation"],
    needsTransport:
      getString("needsTransport") === ""
        ? null
        : getString("needsTransport") === "true",
    interestedInBaptism:
      getString("interestedInBaptism") === ""
        ? null
        : getString("interestedInBaptism") === "true",
    churchName: getString("churchName"),
    campRole: getString("campRole") as CampRegistrationFormValues["campRole"],
    hasAllergies:
      getString("hasAllergies") === ""
        ? null
        : getString("hasAllergies") === "true",
    allergiesDetails: getString("allergiesDetails"),
    phone: getString("phone"),
    emergencyName: getString("emergencyName"),
    emergencyPhone: getString("emergencyPhone"),
    emergencyRelationship: getString("emergencyRelationship"),
    emergencyAddress: getString("emergencyAddress"),
    guardianName: getString("guardianName"),
    guardianRelationship:
      getString("guardianRelationship") as CampRegistrationFormValues["guardianRelationship"],
    guardianCurp: getString("guardianCurp"),
    guardianPhone: getString("guardianPhone"),
    guardianEmail: getString("guardianEmail"),
    guardianSignatureDataUrl: getString("guardianSignatureDataUrl"),
    guardianIdFile: guardianId instanceof File && guardianId.size > 0 ? guardianId : null,
    termsAccepted: getString("termsAccepted") === "true",
  };
}
