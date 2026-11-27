import { FlowApp } from "@/containers/FlowApp";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function Home() {
  return <FlowApp defaultLocale={getEnv().APP_LOCALE_DEFAULT} />;
}
