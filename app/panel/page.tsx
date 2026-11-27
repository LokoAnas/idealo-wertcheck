import { PanelApp } from "@/containers/PanelApp";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

// EXTENSION_SPEC §5.3: the panel the browser extension frames (side panel or drawer). It is the
// website's own flow in a narrow column: /panel?session=<id>.
export default async function PanelPage({ searchParams }: { searchParams: Promise<{ session?: string | string[] }> }) {
  const { session } = await searchParams;
  const id = Array.isArray(session) ? session[0] : session;
  return <PanelApp sessionId={id} defaultLocale={getEnv().APP_LOCALE_DEFAULT} />;
}
