import { NextResponse } from "next/server";
import { getBaseUrl, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const baseUrl = getBaseUrl(request);

  if (!code || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.redirect(`${baseUrl}/?authError=google_oauth_failed`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${baseUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${baseUrl}/?authError=google_token_error`);
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${baseUrl}/?authError=google_no_token`);
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      id: string;
      email: string;
      name?: string;
      picture?: string;
    };

    const user = {
      id: `google_${profile.id}`,
      email: profile.email,
      name: profile.name || profile.email.split("@")[0],
      username: profile.email.split("@")[0].replace(/[^a-z0-9-]/gi, "-").toLowerCase(),
      avatarUrl: profile.picture,
      provider: "google" as const,
    };

    const res = NextResponse.redirect(`${baseUrl}/`);
    res.cookies.set(SESSION_COOKIE_NAME, signSessionToken(user), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.redirect(`${baseUrl}/?authError=google_callback_error`);
  }
}
