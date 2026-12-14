import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const r = await currentUser();
  if (!r) redirect("/login");
  redirect(r.session.portal === "admin" ? "/admin" : "/dashboard");
}
