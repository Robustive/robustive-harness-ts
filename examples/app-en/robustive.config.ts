import { defineConfig } from "@robustive/robustive-harness-ts"

// The sample app with English scene names. `yarn examples` runs it with this config
export default defineConfig({
  usecases: ["src/domain/usecases/account/signIn.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams",
  // The scenes say backend… / frontend…, so the product is client-server
  architecture: "client-server",
  // Scaffolds import other files with the aliases (@domain/…, @shared/…); the default is relative paths
  code: { imports: "alias" }
})
