import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// Private maintenance tooling only; production functions use their runtime identity.
// Reuse Firebase CLI login in memory, never print/export its refresh token or write ADC.
export function maintenanceDb(project, args) {
  initializeApp({projectId: project});
  const db = getFirestore();
  if (project === "demo-luremslanding") return db;
  const position = args.indexOf("--firebase-cli-root");
  if (position < 0 || !args[position + 1]) throw new Error("FIREBASE_CLI_ROOT_REQUIRED");
  const requireCli = createRequire(resolve(args[position + 1], "package.json"));
  const version = requireCli("./package.json").version;
  if (!version.startsWith("15.")) throw new Error("FIREBASE_CLI_VERSION_REVIEW_REQUIRED");
  const {configstore} = requireCli("./lib/configstore.js");
  const api = requireCli("./lib/api.js");
  const tokens = configstore.get("tokens");
  if (!configstore.get("user") || !tokens?.refresh_token) throw new Error("FIREBASE_LOGIN_REQUIRED");
  db.settings({credentials: {type: "authorized_user", client_id: api.clientId(),
    client_secret: api.clientSecret(), refresh_token: tokens.refresh_token}});
  return db;
}
