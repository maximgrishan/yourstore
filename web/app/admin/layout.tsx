import { Toaster } from "sonner";

import "./admin.css";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin">
      {children}
      <Toaster />
    </div>
  );
}
