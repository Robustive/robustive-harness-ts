import { defineConfig } from "robustive-harness-ts"

// The sample app with English scene names. `yarn examples` runs it with this config
export default defineConfig({
  usecases: ["src/domain/usecases/account/signIn.ts"],
  source: ["src"],
  project: "tsconfig.json",
  out: "diagrams"
})
