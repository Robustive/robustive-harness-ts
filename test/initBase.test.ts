import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  exampleFiles,
  initBaseFiles,
  type InitBaseOptions,
  type InitExamplePaths
} from "../src/core/index.js"
import { linkModules, ROOT } from "./helpers.js"

/*
 * init が置く土台と見本（SPEC 8.10 節、specifications/init.md の 6 節、7 節）を、本物の Robustive-ts（devDependencies の
 * @robustive/robustive-ts）に当てて確かめる。一時のフォルダに init を流し、node_modules を、このリポジトリのものへの
 * リンクで用意して、型の検査（tsc）と、振る舞いの試験（vitest を子のプロセスで）を流す。土台の文はテンプレートの文字なので、
 * このリポジトリの yarn typecheck では型を見られない。その役を、この試験が受け持つ
 */

const dir = mkdtempSync(join(tmpdir(), "robustive-init-base-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

let count = 0

const TSC = join(ROOT, "node_modules", "typescript", "bin", "tsc")
const VITEST = join(ROOT, "node_modules", "vitest", "vitest.mjs")

/** 厳しい設定（Vite のスケルトンの tsconfig.app.json に近いもの。コンストラクタの引数の欄、enum などを断る） */
const STRICT_TSCONFIG = `{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedSideEffectImports": true,
    "allowImportingTsExtensions": true,
    "moduleDetection": "force",
    "noImplicitOverride": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}
`

/** 一時のフォルダの、まっさらのプロダクト（package.json だけ） */
function product(): string {
  const d = join(dir, `case${++count}`)
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, "package.json"), '{ "name": "app", "private": true, "type": "module" }\n')
  return d
}

/** 命令を、そのフォルダで流す（規約の文は、パッケージの中の実物） */
function cli(d: string, argv: readonly string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-24 00:00 +09:00",
    git: () => null,
    cwd: () => d
  }
  const code = run(argv, io)
  return { code, out: stdout.join(""), err: stderr.join("") }
}

/** init を流し、node_modules と、厳しい tsconfig を用意する */
function initialized(argv: readonly string[]): string {
  const d = product()
  const r = cli(d, ["init", ...argv])
  expect(r.err).toBe("")
  expect(r.code).toBe(0)
  linkModules(d)
  writeFileSync(join(d, "tsconfig.strict.json"), STRICT_TSCONFIG)
  return d
}

/** 子のプロセスを流す（符号と、出力） */
function spawn(d: string, args: readonly string[]): { code: number; out: string } {
  // 親の vitest の印を、子に渡さない（子が、自分を、親の作業者と取り違えないように）。
  // 色も切る（FORCE_COLOR があると、子の出力に色の符号が入り、文で比べられなくなる）
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        ([k]) => !k.startsWith("VITEST") && k !== "NODE_OPTIONS" && k !== "FORCE_COLOR"
      )
    ),
    NO_COLOR: "1"
  }
  try {
    const out = execFileSync(process.execPath, args, {
      cwd: d,
      env,
      encoding: "utf8",
      stdio: "pipe"
    })
    return { code: 0, out }
  } catch (e) {
    const x = e as { status?: number; stdout?: string; stderr?: string }
    return { code: x.status ?? 1, out: `${x.stdout ?? ""}${x.stderr ?? ""}` }
  }
}

/** init の作る tsconfig.json と、厳しい設定の、両方で、型の検査が通る */
function expectTypeChecks(d: string): void {
  for (const project of ["tsconfig.json", "tsconfig.strict.json"]) {
    const r = spawn(d, [TSC, "-p", project])
    expect(r.out, project).toBe("")
    expect(r.code, project).toBe(0)
  }
}

/**
 * バックエンドの口を、直に叩く試験（プロダクトの中に置く）。入口でないシーンは 404、形の悪い値は 400、だれでもない人は 401。
 * シーンの名前は、言語で変わるので、言語ごとに埋める（試験の中では、keys で引く）
 */
const usecaseApiSpec = (names: {
  readonly write: string
  readonly record: string
  readonly truncate: string
  readonly show: string
}): string => `import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import { createBackendChoreographyTable } from "../../backend/dependencies"
import { type BackendChoreographies, createUsecaseApi } from "../../backend/usecaseApi"

const keys = R.notes.addNote.keys
const write = keys.basics.${names.write}
const record = keys.basics.${names.record}
const truncate = keys.alternatives.${names.truncate}
const show = keys.goals.${names.show}

const request = (course: string, scene: string, values: Record<string, unknown>) => ({
  domain: "notes",
  usecase: "addNote",
  course,
  scene,
  values,
  id: "t-1"
})

describe("usecase API", () => {
  const api = createUsecaseApi({ choreographies: createBackendChoreographyTable() })
  const user = new AuthenticatedUser({ id: "u-1" })

  it("accepts an endpoint", async () => {
    const response = await api(request("basics", record, { text: "x" }), user)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ course: "goals", scene: show })
  })

  it("answers 404 for a scene that is not an endpoint, whoever sends it", async () => {
    for (const actor of [user, new Nobody()]) {
      expect((await api(request("basics", write, { text: "x" }), actor)).status).toBe(404)
      expect((await api(request("alternatives", truncate, { text: "x" }), actor)).status).toBe(404)
      expect((await api(request("goals", show, {}), actor)).status).toBe(404)
      expect((await api(request("basics", "constructor", {}), actor)).status).toBe(404)
      expect((await api(request("alternatives", record, { text: "x" }), actor)).status).toBe(404)
    }
  })

  it("answers 400 for values of the wrong shape", async () => {
    expect((await api(request("basics", record, { text: 42 }), user)).status).toBe(400)
  })

  it("answers 401 with the goal for someone not signed in", async () => {
    const response = await api(request("basics", record, { text: "x" }), new Nobody())
    expect(response.status).toBe(401)
    expect(response.body).toMatchObject({ course: "goals" })
  })

  it("passes the actor to the endpoint, per kind (a refused kind never reaches it)", async () => {
    const real = createBackendChoreographyTable()
    const seen: unknown[] = []
    const spied: BackendChoreographies = {
      notes: {
        addNote: () => {
          const c = real.notes.addNote()
          return {
            ...c,
            behavior: (actor, scenario) => {
              // 委譲は、endpoints を、型でなく、名前で引く（Choreography の型には、入口が無い）
              const b = c.behavior(actor, scenario) as unknown as Record<string, any>
              return {
                ...b,
                endpoints: {
                  basics: {
                    [record]: (raw: unknown, who: unknown) => {
                      seen.push(who)
                      return b.endpoints.basics[record](raw, who)
                    }
                  }
                }
              } as never
            }
          }
        }
      }
    }
    const spiedApi = createUsecaseApi({ choreographies: spied })
    expect((await spiedApi(request("basics", record, { text: "x" }), user)).status).toBe(200)
    expect(seen).toEqual([user])
    expect(seen[0]).toBe(user)
    expect((await spiedApi(request("basics", record, { text: "x" }), new Nobody())).status).toBe(401)
    expect(seen).toEqual([user])
  })
})
`

/**
 * 入口の関数の `actor` の型が、宣言（`static authorizations`）から絞られていることを、型の検査で見る（プロダクトの中に置く。
 * vitest は流さない）。見本の入口（記録のシーン）を始められるのは、サインインした人だけ
 */
const endpointActorTypeTest = (names: {
  readonly record: string
  readonly truncate: string
}): string => `import { type Actor, AuthenticatedUser, Nobody } from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import { AddNoteScenario } from "../../../domain/usecases/notes/addNote"
import { type Entrypoint, type EntryActor, entrypointsOf } from "../../shared/endpoints"
import type { createAddNoteBehavior } from "../../shared/behaviors/notes/addNote.behavior"

const record = R.notes.addNote.keys.basics.${names.record}
type Endpoint = ReturnType<ReturnType<typeof createAddNoteBehavior>>["endpoints"]["basics"][typeof record]
type Starter = Parameters<Endpoint>[1]
type Declared = EntryActor<typeof AddNoteScenario.authorizations, "basics", typeof record>

export const signedIn: Starter = new AuthenticatedUser({ id: "u-1" })
export const declared: Declared = signedIn
// @ts-expect-error だれでもない人は、宣言に無いので、入口のアクターにならない
export const nobody: Starter = new Nobody()
// @ts-expect-error 宣言に無い名前は、始められる種別が無い（never）
export const none: EntryActor<typeof AddNoteScenario.authorizations, "basics", "nope"> = signedIn

// entrypointsOf の絞り方は、入口の actor の型（EntryActor）と同じ
const entrypoints = entrypointsOf(AddNoteScenario)
type Narrowed = (typeof entrypoints)["basics"][typeof record] extends Entrypoint<infer A> ? A : never
export const narrowed: Narrowed = declared
export const back: Declared = {} as Narrowed

export function accountOf(actor: Actor): string | undefined {
  // @ts-expect-error 絞る前は、名義（account）を読めない
  actor.account
  if (!entrypoints.basics[record].canBeInteractedBy(actor)) return undefined
  return actor.account.id
}

// @ts-expect-error 宣言に無いシーン（切り詰める）は、引けない
entrypoints.alternatives[R.notes.addNote.keys.alternatives.${names.truncate}]
// @ts-expect-error 宣言に無い名前は、引けない
entrypoints.basics.nope
`

/**
 * 宣言から、アクターの型を絞る部品（`entrypointsOf`）の実行時の試験（プロダクトの中に置く）。宣言どおりに真偽を返し、
 * シーンの本体が絞れずに断ると、口は、だれでもない人に 401、ほかの種別に 403 で答える。名義は、アクターから取る
 */
const entrypointsSpec = (names: {
  readonly write: string
  readonly record: string
  readonly show: string
}): string => `import { describe, expect, it } from "vitest"
import { type Actor, AuthenticatedUser, Nobody } from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import { AddNoteScenario } from "../../../domain/usecases/notes/addNote"
import { createBackendChoreographyTable } from "../../backend/dependencies"
import { type BackendChoreographies, createUsecaseApi } from "../../backend/usecaseApi"
import { actorRefusalOf, entrypointsOf, entryRefusalOf, EntryRefused } from "../../shared/endpoints"

const keys = R.notes.addNote.keys
const write = keys.basics.${names.write}
const record = keys.basics.${names.record}
const show = keys.goals.${names.show}

/** 宣言に無い種別のアクター（土台の Actor には無い種別。403 を見るため） */
const stranger = { kind: "stranger" } as unknown as Actor

const request = (values: Record<string, unknown>) => ({
  domain: "notes",
  usecase: "addNote",
  course: "basics",
  scene: record,
  values,
  id: "t-1"
})

/** シーンの本体（behavior を作るとき）にだけ、別のアクターを渡す（入口を通らない道で、本体が断るのを見る） */
function bodySees(actor: Actor): BackendChoreographies {
  const real = createBackendChoreographyTable()
  return {
    notes: {
      addNote: () => {
        const c = real.notes.addNote()
        return { ...c, behavior: (_actor, scenario) => c.behavior(actor, scenario) }
      }
    }
  }
}

describe("entrypointsOf", () => {
  const user = new AuthenticatedUser({ id: "u-1" })
  const entrypoints = entrypointsOf(AddNoteScenario)

  it("answers by the declaration", () => {
    expect(entrypoints.basics[write].canBeInteractedBy(user)).toBe(true)
    expect(entrypoints.basics[record].canBeInteractedBy(user)).toBe(true)
    expect(entrypoints.basics[record].canBeInteractedBy(new Nobody())).toBe(false)
    expect(entrypoints.basics[record].canBeInteractedBy(stranger)).toBe(false)
    expect(Object.keys(entrypoints.basics).sort()).toEqual([record, write].sort())
    expect(Object.keys(entrypoints.alternatives)).toEqual([])
  })

  it("refuses with 401 for someone not signed in and 403 for other kinds", () => {
    expect(actorRefusalOf(new Nobody())).toEqual({ status: 401, code: "unauthorized" })
    expect(actorRefusalOf(user)).toEqual({ status: 403, code: "forbidden" })
    const refusal = entryRefusalOf(new Nobody(), record)
    expect(refusal).toBeInstanceOf(EntryRefused)
    expect(refusal.scene).toBe(record)
  })

  it("lets the API answer 401 or 403 when a scene can't narrow the actor", async () => {
    const nobody = createUsecaseApi({ choreographies: bodySees(new Nobody()) })
    expect(await nobody(request({ text: "x" }), user)).toEqual({
      status: 401,
      body: { error: "unauthorized" }
    })
    const other = createUsecaseApi({ choreographies: bodySees(stranger) })
    expect(await other(request({ text: "x" }), user)).toEqual({
      status: 403,
      body: { error: "forbidden" }
    })
  })

  it("records the note under the actor's identity", async () => {
    const api = createUsecaseApi({ choreographies: createBackendChoreographyTable() })
    const response = await api(request({ text: "x", authorId: "u-2" }), user)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ scene: show, note: { text: "x", authorId: "u-1" } })
  })
})
`

/**
 * 外から来た悪い要求を、バックエンドの口に送る試験（プロダクトの中に置く）。入口とシーンの処理を覗き、混ぜた鍵が届かないこと、
 * シーンを動かさずに値が返らないこと、名前の取り違えが無いこと、プロトタイプが汚れないことを見る
 */
const hostileApiSpec = (names: {
  readonly write: string
  readonly record: string
  readonly show: string
}): string => `import { describe, expect, it } from "vitest"
import { AuthenticatedUser, Nobody } from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import { createBackendChoreographyTable } from "../../backend/dependencies"
import { type BackendChoreographies, createUsecaseApi } from "../../backend/usecaseApi"

type Loose = Record<string, any>

const keys = R.notes.addNote.keys
const write = keys.basics.${names.write}
const record = keys.basics.${names.record}
const show = keys.goals.${names.show}

const DROPPED = ["meta", "scene", "course", "directive", "__proto__", "constructor", "prototype"]

/** 本物の choreography の、入口とシーンの処理に渡った値を、覗く */
function spied(seen: { raw: Loose[]; scene: Loose[] }): BackendChoreographies {
  const real = createBackendChoreographyTable()
  return {
    notes: {
      addNote: () => {
        const c = real.notes.addNote()
        return {
          ...c,
          behavior: (actor, scenario) => {
            const b = c.behavior(actor, scenario) as unknown as Loose
            return {
              ...b,
              endpoints: {
                basics: {
                  [record]: (raw: Loose, actor: unknown) => {
                    seen.raw.push(raw)
                    return b.endpoints.basics[record](raw, actor)
                  }
                }
              },
              [record]: (values: Loose) => {
                seen.scene.push(values)
                return b[record](values)
              }
            } as never
          }
        }
      }
    }
  }
}

const request = (fields: Loose) => ({
  domain: "notes",
  usecase: "addNote",
  course: "basics",
  scene: record,
  values: { text: "x" },
  id: "t-1",
  ...fields
}) as never

/** JSON.parse が own の鍵として入れる __proto__ を含む値 */
const hostileValues = (): Loose =>
  JSON.parse(
    '{"text":"x","meta":{"id":"m-1"},"scene":"' + show + '","course":"goals",' +
      '"directive":{"case":"responseWith","statusCode":299},' +
      '"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true}}'
  )

const expectClean = (value: Loose): void => {
  expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
  for (const key of DROPPED.filter((k) => k !== "scene" && k !== "course")) {
    expect(Object.prototype.hasOwnProperty.call(value, key), key).toBe(false)
  }
}

describe("usecase API against hostile requests", () => {
  const user = new AuthenticatedUser({ id: "u-1" })
  const actors = [user, new Nobody()]

  it("drops the marker keys before they reach the endpoint and the scene", async () => {
    expect(JSON.parse(JSON.stringify(hostileValues()))).toHaveProperty("text")
    expect(Object.prototype.hasOwnProperty.call(hostileValues(), "__proto__")).toBe(true)
    const seen = { raw: [] as Loose[], scene: [] as Loose[] }
    const api = createUsecaseApi({ choreographies: spied(seen) })
    const response = await api(request({ values: hostileValues() }), user)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ course: "goals", scene: show, note: { text: "x" } })
    expect(seen.raw).toHaveLength(1)
    expect(seen.scene).toHaveLength(1)
    for (const value of [...seen.raw, ...seen.scene]) {
      expectClean(value)
      expect(value.text).toBe("x")
    }
    expect(Object.keys(seen.raw[0] ?? {})).toEqual(["text"])
    expect(Object.keys(seen.scene[0] ?? {})).toEqual(["text"])
    expectClean(response.body as Loose)
    expect(({} as Loose).polluted).toBeUndefined()
  })

  it("never answers with the sent values without running a scene", async () => {
    for (const actor of actors) {
      const seen = { raw: [] as Loose[], scene: [] as Loose[] }
      const api = createUsecaseApi({ choreographies: spied(seen) })
      const directive = { case: "responseWith", statusCode: 299 }
      const sent = [
        request({ values: { text: "x", directive } }),
        request({ course: "goals", scene: show, values: { note: { text: "sent" } } }),
        request({ course: "goals", scene: show, values: { note: { text: "sent" }, directive } })
      ]
      for (const r of sent) {
        const response = await api(r, actor)
        expect(JSON.stringify(response.body)).not.toContain("sent")
        expect(response.status).not.toBe(299)
      }
      expect(seen.raw.length).toBe(seen.scene.length)
    }
  })

  it("answers 404 for course goals, a scene not an endpoint, and names not in the definitions", async () => {
    const odd = ["toString", "__proto__", "constructor", "hasOwnProperty", "valueOf", "then", "nope", ""]
    for (const actor of actors) {
      const seen = { raw: [] as Loose[], scene: [] as Loose[] }
      const api = createUsecaseApi({ choreographies: spied(seen) })
      const sent = [
        request({ course: "goals", scene: show }),
        request({ course: "goals", scene: record }),
        request({ scene: write }),
        request({ scene: show }),
        request({ course: "alternatives" }),
        ...odd.flatMap((name) => [
          request({ domain: name }),
          request({ usecase: name }),
          request({ course: name }),
          request({ scene: name }),
          request({ course: "goals", scene: name })
        ]),
        request({ domain: 1 }),
        request({ course: ["basics"] }),
        request({ scene: [record] }),
        request({ scene: { toString: () => record } })
      ]
      for (const r of sent) {
        const response = await api(r, actor)
        expect(response, JSON.stringify(r)).toEqual({ status: 404, body: { error: "notFound" } })
      }
      expect(seen.raw).toEqual([])
      expect(seen.scene).toEqual([])
    }
  })

  it("answers 400 for values that are not an object", async () => {
    const seen = { raw: [] as Loose[], scene: [] as Loose[] }
    const api = createUsecaseApi({ choreographies: spied(seen) })
    for (const values of [null, undefined, [], ["x"], "x", 42, true]) {
      const response = await api(request({ values }), user)
      expect(response, JSON.stringify(values)).toEqual({ status: 400, body: { error: "invalid" } })
    }
    expect(seen.scene).toEqual([])
  })

  it("leaves Object.prototype alone", () => {
    expect(({} as Loose).polluted).toBeUndefined()
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "polluted")).toBe(false)
  })
})
`

/**
 * フロントの渡す口に、悪い応答の本文を返す試験（プロダクトの中に置く）。ゴールでない本文は UsecaseApiError、
 * 混ぜた鍵は、フロントのゴールのコンテキストに残らない
 */
const hostileHandOverSpec = (names: {
  readonly record: string
  readonly show: string
}): string => `import { describe, expect, it } from "vitest"
import { R } from "../../../domain/usecases"
import { AddNoteScenario } from "../../../domain/usecases/notes/addNote"
import { createHandOverToBackend } from "../../frontend-shared/handOverToBackend"
import { UsecaseApiError, type UsecaseResponse } from "../../shared/handOverToBackend"

type Loose = Record<string, any>

const keys = R.notes.addNote.keys
const record = keys.basics.${names.record}
const show = keys.goals.${names.show}

async function handOver(response: UsecaseResponse): Promise<Loose> {
  const scenario = new AddNoteScenario("notes", "addNote", "t-1")
  const port = createHandOverToBackend(async () => response)
  const entry = scenario.basics[record]({ text: "x" })
  return (await port(entry as never, scenario as never)) as Loose
}

describe("frontend hand-over against hostile bodies", () => {
  it("drops the marker keys from a goal", async () => {
    const body = JSON.parse(
      '{"scene":"' + show + '","course":"goals","note":{"text":"x"},"meta":{"id":"m-1"},' +
        '"directive":{"case":"responseWith","statusCode":299},' +
        '"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true}}'
    )
    const context = await handOver({ status: 200, body })
    expect(context.scene).toBe(show)
    expect(context.course).toBe("goals")
    expect(context.note).toEqual({ text: "x" })
    expect(Object.getPrototypeOf(context)).toBe(Object.prototype)
    for (const key of ["meta", "directive", "__proto__", "constructor", "prototype"]) {
      expect(Object.prototype.hasOwnProperty.call(context, key), key).toBe(false)
    }
    expect(({} as Loose).polluted).toBeUndefined()
  })

  it("fails with UsecaseApiError for a body that is not a goal", async () => {
    const bodies: unknown[] = [
      null,
      undefined,
      "x",
      42,
      [],
      [{ scene: show, course: "goals" }],
      {},
      { scene: show },
      { scene: show, course: "basics" },
      { scene: record, course: "basics" },
      { scene: record, course: "goals" },
      ...["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "nope", ""].map(
        (scene) => ({ scene, course: "goals" })
      ),
      JSON.parse('{"__proto__":{"scene":"' + show + '","course":"goals"}}'),
      { scene: ["x"], course: "goals" }
    ]
    for (const body of bodies) {
      await expect(handOver({ status: 200, body }), JSON.stringify(body)).rejects.toBeInstanceOf(
        UsecaseApiError
      )
    }
  })
})
`

/**
 * サインインしていない人の種別が 2 つ（`nobody`、`signedOutUser`）の形の試験（プロダクトの中に置く。
 * specifications/authorizations.md の 7 節）。どちらも、断られたら 401 で、行き先のゴールで終わる。サインインしたあとの種別は通る
 */
const signInKindsSpec = (names: {
  readonly write: string
  readonly record: string
}): string => `import { describe, expect, it } from "vitest"
import {
  AuthenticatedUser,
  isUnauthenticated,
  Nobody,
  SignedInUser,
  SignedOutUser
} from "../../../domain/actors"
import { R } from "../../../domain/usecases"
import { createBackendChoreographyTable } from "../../backend/dependencies"
import { createUsecaseApi } from "../../backend/usecaseApi"
import { actorRefusalOf } from "../../shared/endpoints"
import { useScenarioRunner } from "../support/scenario"

const U = R.notes.addNote
const record = U.keys.basics.${names.record}

const request = (values: Record<string, unknown>) => ({
  domain: "notes",
  usecase: "addNote",
  course: "basics",
  scene: record,
  values,
  id: "t-1"
})

describe("two kinds not signed in", () => {
  const api = createUsecaseApi({ choreographies: createBackendChoreographyTable() })
  const scenario = useScenarioRunner()

  it("reads the sign-in table", () => {
    expect(isUnauthenticated(new Nobody())).toBe(true)
    expect(isUnauthenticated(new SignedOutUser())).toBe(true)
    expect(isUnauthenticated(new AuthenticatedUser({ id: "u-1" }))).toBe(false)
    expect(isUnauthenticated(new SignedInUser({ id: "u-2" }))).toBe(false)
    expect(actorRefusalOf(new SignedOutUser())).toEqual({ status: 401, code: "unauthorized" })
    expect(actorRefusalOf(new SignedInUser({ id: "u-2" }))).toEqual({
      status: 403,
      code: "forbidden"
    })
  })

  it("answers 401 with the goal to sign in, for the second kind too", async () => {
    for (const actor of [new Nobody(), new SignedOutUser()]) {
      const response = await api(request({ text: "x" }), actor)
      expect(response.status).toBe(401)
      expect(response.body).toMatchObject({ course: "goals", scene: U.keys.goals.${SIGN_IN_GOAL} })
    }
  })

  it("accepts the kind after signing in", async () => {
    const response = await api(request({ text: "x" }), new SignedInUser({ id: "u-2" }))
    expect(response.status).toBe(200)
  })

  it("ends the frontend scenario with the goal to sign in", async () => {
    const result = await scenario.run(U.basics.${names.write}({ text: "x" }), new SignedOutUser())
    expect(result.path).toEqual([U.keys.basics.${names.write}, U.keys.goals.${SIGN_IN_GOAL}])
  })

  it("ends with the goal when the backend refuses the second kind", async () => {
    const result = await scenario.run(
      U.basics.${names.write}({ text: "x" }),
      new SignedInUser({ id: "u-2" }),
      { backendActor: new SignedOutUser() }
    )
    expect(result.path).toEqual([
      U.keys.basics.${names.write},
      U.keys.basics.${names.record},
      U.keys.goals.${SIGN_IN_GOAL}
    ])
  })
})
`

/** 見本の、サインインを求めるゴール（日本語） */
const SIGN_IN_GOAL = "サインインしていない場合_フロントエンドはサインインを求める"

/**
 * 行き先の表の型（`UnauthorizedGoals`）の鍵は、サインインしたあとの種別（`signIn` の先の全部）のどれかが始められるシーンの、
 * ちょうど全部（型の検査で見る。vitest は流さない）
 */
const UNAUTHORIZED_GOALS_TYPES = `import { empty, type Scenes } from "@robustive/robustive-ts"
import type { UnauthorizedGoals } from "../../shared/scenarioDelegate"

const ZScenes = {
  basics: { a: empty, b: empty, c: empty },
  alternatives: { d: empty },
  goals: { g: empty }
} satisfies Scenes
type Z = typeof ZScenes
type T = {
  readonly authenticatedUser: { readonly basics: readonly ["a"] }
  readonly signedInUser: { readonly basics: readonly ["b"]; readonly alternatives: readonly ["d"] }
  readonly nobody: { readonly basics: readonly ["c"] }
}
declare const goal: () => never

export const exact = {
  basics: { a: goal, b: goal },
  alternatives: { d: goal }
} satisfies UnauthorizedGoals<T, Z>

export const fewer = {
  // @ts-expect-error 鍵が足りない（b は、サインインしたあとの種別 signedInUser が始められる）
  basics: { a: goal },
  alternatives: { d: goal }
} satisfies UnauthorizedGoals<T, Z>

export const more = {
  // @ts-expect-error 余る鍵（c は、サインインしていない人だけが始められる）
  basics: { a: goal, b: goal, c: goal },
  alternatives: { d: goal }
} satisfies UnauthorizedGoals<T, Z>

// サインインしたあとの種別が 1 つも無い宣言では、表は空の形
export const none = {} satisfies UnauthorizedGoals<{ readonly nobody: { readonly basics: readonly ["c"] } }, Z>
`

/** 見本のシーンの名前（言語ごと。口の試験に埋める） */
const NAMES = {
  ja: {
    write: "ユーザはメモを書く",
    record: "バックエンドはメモを記録する",
    truncate: "長すぎる場合_バックエンドはメモを切り詰める",
    show: "フロントエンドは足したメモを表示する"
  },
  en: {
    write: "userWritesNote",
    record: "backendRecordsNote",
    truncate: "tooLong_backendTruncatesNote",
    show: "frontendShowsAddedNote"
  }
} as const

describe("init の土台（本物の Robustive-ts に当てる）", { timeout: 120_000 }, () => {
  for (const lang of ["ja", "en"] as const) {
    it(`${lang}: ユースケースが 0 個でも、型の検査が通り、check は 0`, () => {
      const d = initialized(["--lang", lang])
      expectTypeChecks(d)
      expect(cli(d, ["check"]).code).toBe(0)
    })

    it(`${lang}: --example で、型の検査、scaffold（全部 [exists]）、振る舞いの試験、口の応答（404、400、401）、check が通る`, () => {
      const d = initialized(["--lang", lang, "--example"])
      mkdirSync(join(d, "src/implementation/test/backend"), { recursive: true })
      writeFileSync(
        join(d, "src/implementation/test/backend/usecaseApi.spec.ts"),
        usecaseApiSpec(NAMES[lang])
      )
      writeFileSync(
        join(d, "src/implementation/test/backend/hostile.spec.ts"),
        hostileApiSpec(NAMES[lang])
      )
      mkdirSync(join(d, "src/implementation/test/frontend"), { recursive: true })
      writeFileSync(
        join(d, "src/implementation/test/frontend/hostile.spec.ts"),
        hostileHandOverSpec(NAMES[lang])
      )
      writeFileSync(
        join(d, "src/implementation/test/backend/entrypoints.spec.ts"),
        entrypointsSpec(NAMES[lang])
      )
      writeFileSync(
        join(d, "src/implementation/test/backend/endpointActor.types.ts"),
        endpointActorTypeTest(NAMES[lang])
      )
      expectTypeChecks(d)
      // init のあとに scaffold を流しても、何も作らず、足りないものも無い（登録の表も、1 バイトも同じ）
      const before = snapshot(d)
      const s = cli(d, ["scaffold"])
      expect(s.err).toBe("")
      expect(s.code).toBe(0)
      expect(s.out).toContain("[gen] 0, [exists] 4, [missing] 0\n")
      expect(s.out).not.toContain("[rewrite]")
      expect(snapshot(d)).toEqual(before)
      // 振る舞いの試験（見本の 4 つ）、口の試験（5 つ）、宣言で絞る部品の試験（4 つ）、悪い要求の試験（バックエンドの口に
      // 5 つ、フロントの渡す口に 2 つ）
      const v = spawn(d, [VITEST, "run"])
      expect(v.out).toMatch(/Tests\s+20 passed \(20\)/)
      expect(v.code).toBe(0)
      const c = cli(d, ["check"])
      expect(c.err).not.toContain("[ERROR]")
      expect(c.code).toBe(0)
      // 図を作ってからの check も 0
      expect(cli(d, ["visualize"]).code).toBe(0)
      expect(cli(d, ["check"]).code).toBe(0)
    })

    it(`${lang}: バックエンドが Java で --example: 型の検査と、scaffold（中立の形と Java）が通る`, () => {
      const d = initialized([
        "--lang",
        lang,
        "--backend",
        "java",
        "--base-package",
        "com.example.app",
        "--example"
      ])
      expect(existsSync(join(d, "src/implementation/backend"))).toBe(false)
      // フロントの届け口（java-usecase-api.md の 9 節）も、2 つの tsconfig の型の検査に入る（RequestInit と fetch は、
      // init の tsconfig.json の lib の DOM が解く）
      expect(existsSync(join(d, "src/implementation/frontend-shared/httpBackendPort.ts"))).toBe(
        true
      )
      // フロントの渡す口は、バックエンドが TypeScript のときと同じ。悪い本文の試験も、同じに通る
      mkdirSync(join(d, "src/implementation/test/frontend"), { recursive: true })
      writeFileSync(
        join(d, "src/implementation/test/frontend/hostile.spec.ts"),
        hostileHandOverSpec(NAMES[lang])
      )
      expectTypeChecks(d)
      const v = spawn(d, [VITEST, "run"])
      expect(v.out).toMatch(/Tests\s+2 passed \(2\)/)
      expect(v.code).toBe(0)
      const s = cli(d, ["scaffold"])
      expect(s.err).toBe("")
      expect(s.code).toBe(0)
      expect(readFileSync(join(d, "contract/scenes.json"), "utf8")).toContain(
        '"typeName": "AddNoteEndpoints"'
      )
      const behavior = join(
        d,
        "java/implementation/src/main/java/com/example/app/implementation/behaviors/notes/AddNoteBehavior.java"
      )
      expect(readFileSync(behavior, "utf8")).toContain("notes.addNote.endpoints.basics.")
      // 入口の型があるので、入口がまだ無いという知らせは出ない
      expect(s.out).not.toContain("Endpoint Not Defined")
      expectTypeChecks(d)
      expect(cli(d, ["check"]).code).toBe(0)
      // 英語なら、Java の生成物と骨組みにも、日本語の文字が無い（SPEC 8.10 節。入口の値の読み手の型の名前
      // `入口の値_<シーン>` は、型の名前なので、言葉で変えない）
      if (lang === "en") {
        for (const [path, text] of snapshot(join(d, "java"))) {
          expect(text.replaceAll("入口の値_", ""), path).not.toMatch(JAPANESE)
        }
      }
    })

    it(`${lang}: 見本を置かずに、定義を 1 つ手で置き、scaffold の雛形のままで、型の検査が通る`, () => {
      const d = initialized(["--lang", lang])
      const options: InitBaseOptions = {
        language: lang,
        backend: "typescript",
        paths: {
          usecases: "src/domain/usecases",
          frontendChoreographies: "src/implementation/frontend-shared/choreographies",
          backendChoreographies: "src/implementation/backend/choreographies",
          scenarioSupport: "src/implementation/test/support/scenario.ts"
        }
      }
      const [definition] = exampleFiles(options, EXAMPLE_PATHS)
      if (definition === undefined) throw new Error("見本の定義が無い")
      mkdirSync(join(d, "src/domain/usecases/notes"), { recursive: true })
      writeFileSync(join(d, definition.path), definition.text)
      const s = cli(d, ["scaffold"])
      expect(s.code).toBe(0)
      expect(s.out).toContain("[gen] 4, [exists] 0, [missing] 0\n")
      const behavior = readFileSync(
        join(d, "src/implementation/shared/behaviors/notes/addNote.behavior.ts"),
        "utf8"
      )
      expect(behavior).toContain("export type AddNoteEndpoints = Endpoints<")
      // 見本（init --example）は、この雛形を埋めたもの: 読み込む先の並び、入口と依存の型、behavior に渡す口が、同じ
      const example = new Map(
        exampleFiles(options, EXAMPLE_PATHS).map((f) => [f.path, f.text] as const)
      )
      const front = readFileSync(join(d, EXAMPLE_PATHS.frontendChoreography), "utf8")
      for (const [path, text] of [
        [EXAMPLE_PATHS.behavior, behavior],
        [EXAMPLE_PATHS.frontendChoreography, front]
      ] as const) {
        expect(importsOf(text), path).toEqual(importsOf(example.get(path) ?? ""))
      }
      for (const block of [
        /export type AddNoteEndpoints = [\s\S]*?\n>\n/,
        /export type AddNoteDependencies = \{[\s\S]*?\n\}\n/
      ]) {
        expect(behavior.match(block)?.[0]).toBe(
          example.get(EXAMPLE_PATHS.behavior)?.match(block)?.[0]
        )
      }
      const handOver = / {2}return \(\) => \(\{\n {4}behavior: [\s\S]*?\n {2}\}\)\n/
      expect(front.match(handOver)?.[0]).toContain("createHandOverToBackend(context.backend)")
      expect(front.match(handOver)?.[0]).toBe(
        example.get(EXAMPLE_PATHS.frontendChoreography)?.match(handOver)?.[0]
      )
      // 英語なら、scaffold が作ったものの全部に、日本語の文字が無い（SPEC 8.10 節。シーンの名前も英語の定義）
      if (lang === "en") {
        const made = [
          ...Object.values(EXAMPLE_PATHS).filter((p) => p !== EXAMPLE_PATHS.behaviorSpec),
          EXAMPLE_PATHS.behaviorSpec,
          "src/domain/usecases/requirements.generated.ts",
          "src/implementation/frontend-shared/choreographies.generated.ts",
          "src/implementation/backend/choreographies.generated.ts"
        ]
        for (const path of made) {
          expect(readFileSync(join(d, path), "utf8"), path).not.toMatch(JAPANESE)
        }
        expect(s.out).not.toMatch(JAPANESE)
      }
      expectTypeChecks(d)
      // 雛形のままの check は 0（まだ書いていない印を数える。入口の印も）
      const c = cli(d, ["check"])
      expect(c.code).toBe(0)
      expect(c.out).toContain("[pending]: entry of basics/")
    })
  }

  // サインインする前とあと（specifications/authorizations.md の 7 節）: signsInAs を 2 つの種別に書いた形
  it("signsInAs を 2 つの種別に書くと、2 つめのサインインしていない人も、行き先のゴールで終わり、口は 401", () => {
    const d = initialized(["--lang", "ja", "--example"])
    const config = join(d, "robustive.config.ts")
    const before = readFileSync(config, "utf8")
    expect(before).toContain(
      'subjects: { actors: { nobody: { name: "ゲスト", signsInAs: "authenticatedUser" }, authenticatedUser: "ユーザ" } },'
    )
    writeFileSync(
      config,
      before.replace(
        'authenticatedUser: "ユーザ" } },',
        'authenticatedUser: "ユーザ", signedOutUser: { name: "B のゲスト", signsInAs: ["signedInUser"] }, signedInUser: "B のユーザ" } },'
      )
    )
    // 種別を足す（プロダクトの手）: アクターのファイルと、見本の宣言
    const actors = join(d, "src/domain/actors/index.ts")
    writeFileSync(
      actors,
      readFileSync(actors, "utf8")
        .replace(
          `  authenticatedUser: "authenticatedUser"\n`,
          `  authenticatedUser: "authenticatedUser",\n  signedOutUser: "signedOutUser",\n  signedInUser: "signedInUser"\n`
        )
        .replace(
          "export type Actor = Nobody | AuthenticatedUser",
          [
            "export class SignedOutUser extends AbstractActor<null, ActorKind> {",
            "  readonly kind = ActorKind.signedOutUser",
            "",
            "  constructor() {",
            "    super(null)",
            "  }",
            "}",
            "",
            "export class SignedInUser extends AbstractActor<Account, ActorKind> {",
            "  readonly kind = ActorKind.signedInUser",
            "  readonly account: Account",
            "",
            "  constructor(account: Account) {",
            "    super(account)",
            "    this.account = account",
            "  }",
            "}",
            "",
            "export type Actor = Nobody | AuthenticatedUser | SignedOutUser | SignedInUser"
          ].join("\n")
        )
    )
    const definition = join(d, "src/domain/usecases/notes/addNote.ts")
    const text = readFileSync(definition, "utf8")
    const granted = text.match(/ {4}authenticatedUser: \{ basics: \[.*\] \}\n/)?.[0] ?? ""
    expect(granted).not.toBe("")
    writeFileSync(
      definition,
      text.replace(
        granted,
        `${granted.replace("\n", ",\n")}${granted.replace("authenticatedUser", "signedInUser")}`
      )
    )
    // scaffold が、サインインの対の表を作り直す
    const s = cli(d, ["scaffold"])
    expect(s.err).toBe("")
    expect(s.code).toBe(0)
    expect(readFileSync(join(d, "src/domain/usecases/signIn.generated.ts"), "utf8")).toContain(
      'export const signIn = {\n  nobody: ["authenticatedUser"],\n  signedOutUser: ["signedInUser"]\n} as const\n'
    )
    mkdirSync(join(d, "src/implementation/test/backend"), { recursive: true })
    writeFileSync(
      join(d, "src/implementation/test/backend/signIn.spec.ts"),
      signInKindsSpec(NAMES.ja)
    )
    writeFileSync(
      join(d, "src/implementation/test/backend/unauthorizedGoals.types.ts"),
      UNAUTHORIZED_GOALS_TYPES
    )
    expectTypeChecks(d)
    // 見本の 4 つ、サインインの 2 つの種別の 5 つ
    const v = spawn(d, [VITEST, "run"])
    expect(v.out).toMatch(/Tests\s+9 passed \(9\)/)
    expect(v.code).toBe(0)
    const c = cli(d, ["check"])
    expect(c.err).not.toContain("[ERROR]")
    expect(c.code).toBe(0)
  })

  it("2 度流しても、同じ結果（見本も、土台も、もうあれば触らない）", () => {
    const d = initialized(["--example"])
    const before = snapshot(d)
    const r = cli(d, ["init", "--example"])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/\[gen\] 0, \[rewrite\] 0, \[exists\] \d+\n/)
    expect(snapshot(d)).toEqual(before)
  })
})

/** 日本語の文字（ひらがな、カタカナ、漢字） */
const JAPANESE = /[぀-ヿ一-鿿]/

/** 読み込む先の並び（行の頭の `import …` と `} from "…"` の道。注釈の中の読み込みは、数えない） */
const importsOf = (text: string): string[] =>
  [...text.matchAll(/^(?:import .*|\}) from ("[^"]+")$/gm)].map((m) => m[1] ?? "")

/** 見本の置き場（既定の設定のとき） */
const EXAMPLE_PATHS: InitExamplePaths = {
  behavior: "src/implementation/shared/behaviors/notes/addNote.behavior.ts",
  frontendChoreography:
    "src/implementation/frontend-shared/choreographies/notes/addNote.choreography.ts",
  backendChoreography: "src/implementation/backend/choreographies/notes/addNote.choreography.ts",
  behaviorSpec: "src/implementation/test/behavior/notes/addNote.behavior.spec.ts"
}

describe("init の土台の文（core）", () => {
  it("土台の読み込みは、相対の道で、置くファイルを指す（別名は 1 つも無い）", () => {
    for (const backend of ["typescript", "java"] as const) {
      const options: InitBaseOptions = {
        language: "ja",
        backend,
        paths: {
          usecases: "app/usecases",
          frontendChoreographies: "web/choreographies",
          backendChoreographies: "server/choreographies",
          scenarioSupport: "tests/support/scenario.ts"
        }
      }
      const files = [
        ...initBaseFiles(options, true),
        ...exampleFiles(options, {
          behavior: "logic/behaviors/notes/addNote.behavior.ts",
          frontendChoreography: "web/choreographies/notes/addNote.choreography.ts",
          backendChoreography: "server/choreographies/notes/addNote.choreography.ts",
          behaviorSpec: "tests/behavior/notes/addNote.behavior.spec.ts"
        })
      ]
      const paths = new Set(files.map((f) => f.path))
      for (const f of files) {
        for (const m of f.text.matchAll(/from "([^"]+)"/g)) {
          const spec = m[1] ?? ""
          if (spec.startsWith("@robustive/") || spec === "vitest") continue
          expect(spec.startsWith("."), `${f.path}: ${spec}`).toBe(true)
          const target = relative(".", join(f.path, "..", spec))
          expect(
            paths.has(`${target}.ts`) || paths.has(`${target}/index.ts`),
            `${f.path}: ${spec}`
          ).toBe(true)
        }
      }
    }
  })

  it("日本語と英語の土台は、注釈のほかは同じ（コードの行が同じ）", () => {
    const of = (language: "ja" | "en") =>
      initBaseFiles(
        {
          language,
          backend: "typescript",
          paths: {
            usecases: "src/domain/usecases",
            frontendChoreographies: "src/implementation/frontend-shared/choreographies",
            backendChoreographies: "src/implementation/backend/choreographies",
            scenarioSupport: "src/implementation/test/support/scenario.ts"
          }
        },
        false
      )
    const code = (text: string): string =>
      text
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("\n")
        .map((l) => l.replace(/\/\/.*$/, "").trimEnd())
        .filter((l) => l !== "")
        .join("\n")
    const ja = of("ja")
    const en = of("en")
    expect(en.map((f) => f.path)).toEqual(ja.map((f) => f.path))
    ja.forEach((f, i) => expect(code(en[i]?.text ?? ""), f.path).toBe(code(f.text)))
    // 英語の土台に、日本語の文字は無い
    // （道具が作る登録の表の頭の 1 行は、scaffold の文のまま）
    for (const f of en.filter((f) => !f.path.endsWith(".generated.ts"))) {
      expect(f.text, f.path).not.toMatch(/[぀-ヿ一-鿿]/)
    }
  })
})

/** フォルダの下の全部のファイル（道 → 中身。node_modules を除く） */
function snapshot(root: string): Map<string, string> {
  const out = new Map<string, string>()
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules") continue
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out.set(relative(root, p), readFileSync(p, "utf8"))
    }
  }
  walk(root)
  return out
}
