import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  hasSupabaseEnv,
  syncAuthUserRecord,
} from "@/modules/auth";

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext) {
    return "/dashboard";
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return "/dashboard";
  }

  return trimmed;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = getSafeNextPath(requestUrl.searchParams.get("next"));
  const fallbackUrl = new URL("/login?error=callback", requestUrl.origin);

  if (!code || !hasSupabaseEnv()) {
    return NextResponse.redirect(fallbackUrl);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      return NextResponse.redirect(fallbackUrl);
    }

    if (data.user) {
      await syncAuthUserRecord(data.user);
    }

    return NextResponse.redirect(new URL(nextPath, requestUrl.origin));
  } catch {
    return NextResponse.redirect(fallbackUrl);
  }
}
