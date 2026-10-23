import { redirect } from "next/navigation";

import { isAdmin } from "@/lib/admin-auth";
import { LoginForm } from "./form";

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <div className="mx-auto flex min-h-screen max-w-sm items-center px-4">
      <LoginForm />
    </div>
  );
}
