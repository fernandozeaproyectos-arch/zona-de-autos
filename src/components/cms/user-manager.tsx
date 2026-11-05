import { useEffect, useState, type FormEvent } from "react";
import { roles, type Actor, type Role } from "@/features/cms/model";
import { cmsApi } from "./cms-api";
interface User {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  active: boolean;
}
export function UserManager({ actor }: { actor: Actor }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => setUsers(await cmsApi<User[]>("/users"));
  useEffect(() => {
    void load().catch((e) =>
      setError(e instanceof Error ? e.message : "No se pudieron cargar los usuarios."),
    );
  }, []);
  const available = roles.filter(
    (role) =>
      actor.role === "superadministrador" ||
      !["superadministrador", "administrador"].includes(role),
  );
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await cmsApi("/users", {
        email: String(data.get("email")),
        name: String(data.get("name")),
        password: String(data.get("password")),
        role: String(data.get("role")),
      });
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al crear el usuario.");
    } finally {
      setBusy(false);
    }
  };
  const update = async (user: User, role: Role, active: boolean) => {
    setBusy(true);
    setError("");
    try {
      await cmsApi(`/users/${user.id}`, { role, active });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al modificar acceso.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section>
      <h2>Usuarios y roles</h2>
      <p>
        Los cambios de rol o activación revocan las sesiones existentes. Un administrador no puede
        modificar administradores ni superadministradores.
      </p>
      {error && (
        <p role="alert" className="cms-error">
          {error}
        </p>
      )}
      <form className="cms-panel" onSubmit={create}>
        <fieldset disabled={busy}>
          <legend>Crear usuario editorial</legend>
          <label>
            Nombre
            <input name="name" required maxLength={200} />
          </label>
          <label>
            Correo
            <input name="email" type="email" required autoComplete="off" />
          </label>
          <label>
            Contraseña inicial
            <input
              name="password"
              type="password"
              minLength={12}
              maxLength={128}
              required
              autoComplete="new-password"
            />
          </label>
          <label>
            Rol
            <select name="role" defaultValue="colaborador">
              {available.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </label>
          <button type="submit">Crear usuario</button>
        </fieldset>
      </form>
      <ul className="cms-records">
        {users.map((user) => {
          const canManage =
            actor.role === "superadministrador" ||
            !["superadministrador", "administrador"].includes(user.role);
          return (
            <li key={user.id}>
              <strong>{user.display_name}</strong>
              <p>
                {user.email} · {user.active ? "Activo" : "Desactivado"}
              </p>
              <label>
                Rol de {user.display_name}
                <select
                  disabled={busy || !canManage}
                  value={user.role}
                  onChange={(e) => {
                    if (window.confirm("¿Cambiar el rol y cerrar sus sesiones?"))
                      void update(user, e.target.value as Role, user.active);
                  }}
                >
                  {[...new Set([user.role, ...available])].map((role) => (
                    <option key={role}>{role}</option>
                  ))}
                </select>
              </label>
              <button
                disabled={busy || !canManage}
                onClick={() => {
                  if (window.confirm("¿Actualizar acceso y cerrar las sesiones de este usuario?"))
                    void update(user, user.role, !user.active);
                }}
              >
                {user.active ? "Desactivar" : "Activar"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
