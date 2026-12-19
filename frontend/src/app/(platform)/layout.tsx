import type { ReactNode } from "react";
import { RuntimeProvider } from "@/lib/execution/mode";
import { AppShell } from "@/components/layout/AppShell";

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <RuntimeProvider>
      <AppShell>{children}</AppShell>
    </RuntimeProvider>
  );
}
