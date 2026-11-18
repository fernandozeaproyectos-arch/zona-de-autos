import { createFileRoute, Link } from "@tanstack/react-router";
import { headMeta } from "@/portal/model";
import { SignIn } from "@/portal/editorial";
import { useSession } from "@/portal/layout";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/auth")({
  head: () =>
    headMeta(
      "Acceso editorial",
      "Acceso seguro al panel de ZonaDeAutos.com.",
      undefined,
      "website",
      undefined,
      true,
    ),
  component: () => {
    const session = useSession();
    return (
      <div className="page">
        <div className="pagehead">
          <h1>Acceso editorial</h1>
        </div>
        {session ? (
          <>
            <p>Sesión iniciada.</p>
            <Button asChild>
              <Link to="/panel">Abrir panel editorial</Link>
            </Button>
          </>
        ) : (
          <SignIn />
        )}
      </div>
    );
  },
});
