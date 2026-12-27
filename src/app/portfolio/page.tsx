import { redirect } from "next/navigation";
import { demoUser } from "@/lib/seed-data";

export default function PortfolioIndexPage() {
  redirect(`/portfolio/${demoUser.username}`);
}
