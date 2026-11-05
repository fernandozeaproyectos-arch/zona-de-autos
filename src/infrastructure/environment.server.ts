export type AppEnvironment = "development" | "staging" | "production";
export interface ServerEnvironment {
  appEnvironment: AppEnvironment;
  databaseUrl?: string;
  storageBucket?: string;
}

// Server callers pass bindings explicitly; never import credentials into client modules.
export function parseServerEnvironment(
  input: Record<string, string | undefined>,
): ServerEnvironment {
  const appEnvironment = input["APP_ENV"];
  if (
    appEnvironment !== "development" &&
    appEnvironment !== "staging" &&
    appEnvironment !== "production"
  ) {
    throw new Error("APP_ENV must be development, staging or production");
  }
  const databaseUrl = input["DATABASE_URL"];
  if (databaseUrl !== undefined) {
    try {
      const url = new URL(databaseUrl);
      if (
        !["postgres:", "postgresql:"].includes(url.protocol) ||
        !url.hostname ||
        !url.pathname.slice(1)
      ) {
        throw new Error();
      }
    } catch {
      throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
    }
  }
  const storageBucket = input["STORAGE_BUCKET"];
  if (storageBucket !== undefined && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(storageBucket)) {
    throw new Error("STORAGE_BUCKET has an invalid format");
  }
  return {
    appEnvironment,
    ...(databaseUrl !== undefined ? { databaseUrl } : {}),
    ...(storageBucket !== undefined ? { storageBucket } : {}),
  };
}
