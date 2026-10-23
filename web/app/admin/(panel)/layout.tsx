import { redirect } from "next/navigation";

import { isAdmin } from "@/lib/admin-auth";
import { AdminNav } from "../nav";
import { LogoutButton } from "../logout";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-6 flex items-center justify-between gap-4">
        <AdminNav />
        <LogoutButton />
      </header>
      {children}
    </div>
  );
}
