import { NextResponse } from "next/server";
import { getConfiguredProviders, getSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    configuredProviders: getConfiguredProviders(),
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
