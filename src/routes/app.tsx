import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Shell } from "@/components/nexus/Shell";
import { NexusProvider } from "@/lib/nexus/store";

export const Route = createFileRoute("/app")({
  // Offline-first workspace: renders from the encrypted device store, so it runs client-side only.
  ssr: false,
  head: () => ({
    meta: [
      { title: "NEXUS ERP — JaeLux Ghana Ltd" },
      { name: "description", content: "Induschain NEXUS ERP workspace." },
    ],
  }),
  component: AppLayout,
});

function AppLayout() {
  return (
    <NexusProvider>
      <Shell>
        <Outlet />
      </Shell>
    </NexusProvider>
  );
}
