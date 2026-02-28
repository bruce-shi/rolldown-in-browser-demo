import { ClientOnly } from "remix-utils/client-only";
import { IDE } from "../components/IDE";
import { IDEProvider } from "../contexts/IDEContext";

export function meta() {
  return [
    { title: "Rolldown Browser Playground" },
    {
      name: "description",
      content: "In-browser React bundler powered by @rolldown/browser",
    },
  ];
}

export default function HomeRoute() {
  return (
    <ClientOnly>
      {() => (
        <IDEProvider>
          <IDE />
        </IDEProvider>
      )}
    </ClientOnly>
  );
}
