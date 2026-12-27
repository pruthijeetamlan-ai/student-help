import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerStore } from "@/lib/store";

const CreateLobbySchema = z.object({
  action: z.literal("CREATE_LOBBY"),
  hackathonId: z.string(),
  teamName: z.string().min(2).max(60),
  projectPitch: z.string().min(8).max(240),
  neededRoles: z.array(z.string()).min(1),
  maxSize: z.number().int().min(2).max(6).default(4),
});

const JoinLobbySchema = z.object({
  action: z.literal("JOIN_LOBBY"),
  lobbyId: z.string(),
  role: z.string().min(2).max(40),
});

export async function GET() {
  const store = getServerStore();
  return NextResponse.json({
    repos: store.repos,
    pullRequests: store.pullRequests,
    hackathons: store.hackathons,
    lobbies: store.lobbies,
  });
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const store = getServerStore();

    if (raw?.action === "JOIN_LOBBY") {
      const parsed = JoinLobbySchema.safeParse(raw);
      if (!parsed.success) return NextResponse.json({ error: "Invalid join request" }, { status: 400 });
      const lobby = store.lobbies.find((l) => l.id === parsed.data.lobbyId);
      if (!lobby) return NextResponse.json({ error: "Lobby not found" }, { status: 404 });
      if (lobby.members.length >= lobby.maxSize) {
        return NextResponse.json({ error: "Team lobby is full" }, { status: 409 });
      }
      if (!lobby.members.some((m) => m.name === store.user.name)) {
        lobby.members.push({ name: store.user.name, role: parsed.data.role });
      }
      return NextResponse.json({ lobby });
    }

    const parsed = CreateLobbySchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid lobby payload" }, { status: 400 });

    const newLobby = {
      id: `lob_${Date.now()}`,
      hackathonId: parsed.data.hackathonId,
      teamName: parsed.data.teamName,
      projectPitch: parsed.data.projectPitch,
      neededRoles: parsed.data.neededRoles,
      maxSize: parsed.data.maxSize,
      creatorName: store.user.name,
      members: [{ name: store.user.name, role: "Founder / Lead" }],
    };
    store.lobbies.unshift(newLobby);
    return NextResponse.json({ lobby: newLobby });
  } catch {
    return NextResponse.json({ error: "Open-source action failed" }, { status: 500 });
  }
}
