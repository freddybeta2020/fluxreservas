"use server";

import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/modules/auth";
import { createOrganizationForOwner } from "./service";

export type CreateOrganizationActionState = {
  error?: string;
} | null;

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

/**
 * Server Action para crear la organización inicial del usuario autenticado
 * durante el onboarding y redirigir al panel `/dashboard`.
 */
export async function createOrganizationAction(
  _prevState: CreateOrganizationActionState,
  formData: FormData
): Promise<CreateOrganizationActionState> {
  const user = await requireAuthenticatedUser();
  const name = getStringField(formData.get("name"));
  const slug = getStringField(formData.get("slug"));

  const result = await createOrganizationForOwner(user.id, { name, slug });
  if (!result.ok) {
    return { error: result.error };
  }

  redirect("/dashboard");
}
