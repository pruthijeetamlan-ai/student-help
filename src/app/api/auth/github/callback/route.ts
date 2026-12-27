import { NextResponse } from "next/server";
import { getBaseUrl, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const baseUrl = getBaseUrl(request);

  if (!code || !process.env.GITHUB_CLIENT_ID || !process.env.GITHUB_CLIENT_SECRET) {
    return NextResponse.redirect(`${baseUrl}/?authError=github_oauth_failed`);
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${baseUrl}/api/auth/github/callback`,
      }),
    });

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${baseUrl}/?authError=github_no_token`);
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
      },
    });
    const ghUser = (await userRes.json()) as {
      id: number;
      login: string;
      name?: string;
      email?: string;
      avatar_url?: string;
    };

    let email = ghUser.email || "";
    if (!email) {
      const emailsRes = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (emailsRes.ok) {
        const list = (await emailsRes.json()) as Array<{ email: string; primary: boolean }>;
        email = list.find((e) => e.primary)?.email || list[0]?.email || `${ghUser.login}@users.noreply.github.com`;
      }
    }

    const user = {
      id: `github_${ghUser.id}`,
      email: email || `${ghUser.login}@users.noreply.github.com`,
      name: ghUser.name || ghUser.login,
      username: ghUser.login.toLowerCase(),
      avatarUrl: ghUser.avatar_url,
      provider: "github" as const,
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
    return NextResponse.redirect(`${baseUrl}/?authError=github_callback_error`);
  }
}
