import { createFileRoute } from "@tanstack/react-router";
import type { JSX } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ragdoll Sandbox" },
      { name: "description", content: "Grab, drag and throw a pixel ragdoll around a physics playground." },
    ],
  }),
  component: Index,
});

function Index(): JSX.Element {
  return <iframe src="/game/index.html" title="Ragdoll Sandbox" className="block h-dvh w-full border-0" />;
}
