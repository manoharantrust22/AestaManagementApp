export const dynamic = "force-dynamic";

import V2Shell from "@/v2/shell/V2Shell";

/**
 * Layout for the v2 app (/v2/*). Root providers (Auth, Site, Query, Toast,
 * Theme, PWA) come from src/app/layout.tsx; this only swaps the shell.
 */
export default function V2AppLayout({ children }: { children: React.ReactNode }) {
  return <V2Shell>{children}</V2Shell>;
}
