import type { SceneDef, Subject, UsecaseDef } from "./model.js"

/**
 * 条件の切れ目。`GoogleOAuthの場合_…` も `アカウントがない場合_…` もあるので、`の` を含めず `場合_` で切る。
 * 条件の文字は、`場合` までを含める（線の文字として、そのまま読めるように）。
 */
const CONDITION_MARK = "場合_"

/** 主語の一覧（SPEC 4.10 節）。種類ごとに、書いた順、重なり無し */
export interface SubjectList {
  readonly actors: readonly string[]
  readonly frontend: readonly string[]
  readonly backend: readonly string[]
  /** 動く側を言わない、システム */
  readonly system: readonly string[]
  /**
   * `static authorizations` の鍵（アクターの種別）に付ける、図の名前（SPEC 4.12.1 節。設定の `subjects.actors` の表。
   * 書いた順）。名前は、アクターの主語にも足してある。省けば、無い
   */
  readonly actorNames?: readonly (readonly [string, string])[]
  /**
   * サインインしていない人の種別 → サインインしたあとの種別（設定の `subjects.actors` の `signsInAs`。書いていなければ、既定の
   * 対。specifications/authorizations.md の 7 節。表の順）。省けば、サインインしていない人は、いない
   */
  readonly signIn?: SignInPairs
}

/** サインインしていない人の種別 → サインインしたあとの種別の並び（表の順。先は、書いた順） */
export type SignInPairs = readonly (readonly [string, readonly string[]])[]

/**
 * 設定の `subjects.actors` の表の値（specifications/authorizations.md の 7 節）。名前（文字）か、物（`name` と、サインインすると
 * なる種別 `signsInAs`。鍵 1 つか、鍵の並び）
 */
export type ActorSetting =
  string | { readonly name: string; readonly signsInAs?: string | readonly string[] }

/** 設定のファイルの `subjects`（SPEC 8.2 節）。既定の一覧に、足す */
export interface SubjectsSetting {
  /** 主語の並びか、鍵 → 名前（か、物）の表（SPEC 4.12.1 節。名前は、主語の並びに足す） */
  readonly actors?: readonly string[] | Readonly<Record<string, ActorSetting>>
  readonly frontend?: readonly string[]
  readonly backend?: readonly string[]
  /** 動く側を言わない、システム */
  readonly system?: readonly string[]
}

/**
 * 既定の一覧（SPEC 4.10 節。設定に書かなくても、効く）。アクターのうち、`ユーザ`、`user` だけが、画面から操作する
 * アクター（`ユーザは` のシーン。SPEC 4.4 節）。`サービス`、`service` は、設定で足したアクターと同じに読む
 */
export const DEFAULT_SUBJECTS: SubjectList = {
  actors: ["ユーザ", "user", "サービス", "service"],
  frontend: ["フロントエンド", "frontend"],
  backend: ["バックエンド", "backend"],
  system: ["システム", "system"]
}

/** 画面から操作するアクター（SPEC 4.10 節。既定の一覧の、アクターの初めの 2 つ） */
const USER_SUBJECTS: readonly string[] = ["ユーザ", "user"]

const KINDS = ["actors", "frontend", "backend", "system"] as const
type Kind = (typeof KINDS)[number]

/** 一覧の中で、同じ主語と見るための形（英語の形の主語は、大文字と小文字を区別しない） */
const subjectKey = (s: string): string => (isEnglishName(s) ? s.toLowerCase() : s)

/** 表の値の名前（物なら `name`。specifications/authorizations.md の 7.1 節） */
const tableNameOf = (value: ActorSetting): string =>
  typeof value === "string" ? value : value.name

/**
 * 設定の `subjects.actors` の、鍵 → 名前の表（SPEC 4.12.1 節。書いた順。値が物なら `name`）。文字の並びで書いたなら、空
 */
export function actorNamesOf(
  actors: SubjectsSetting["actors"] | undefined
): (readonly [string, string])[] {
  if (actors === undefined || Array.isArray(actors)) return []
  return Object.entries(actors as Readonly<Record<string, ActorSetting>>).map(
    ([kind, value]) => [kind, tableNameOf(value)] as const
  )
}

/** 既定の対（どの値にも `signsInAs` が無く、表に両方の鍵があるとき。specifications/authorizations.md の 7.1 節） */
const DEFAULT_SIGN_IN = { from: "nobody", to: "authenticatedUser" } as const

/**
 * 設定の `subjects.actors` の、サインインしていない人の種別 → サインインしたあとの種別（specifications/authorizations.md の
 * 7.1 節）。`signsInAs` を書いた種別を、表の順に（先は、書いた順）。どの値にも書いていなければ、表に `nobody` と
 * `authenticatedUser` の両方があるときだけ、その対。表でなければ、空。読む所が、誤りを先に止めている前提（先が鍵にあるかは、
 * 見直さない）
 */
export function signInOf(actors: SubjectsSetting["actors"] | undefined): SignInPairs {
  if (actors === undefined || Array.isArray(actors)) return []
  const entries = Object.entries(actors as Readonly<Record<string, ActorSetting>>)
  const pairs: (readonly [string, readonly string[]])[] = []
  for (const [kind, value] of entries) {
    if (typeof value === "string" || value.signsInAs === undefined) continue
    const to = value.signsInAs
    pairs.push([kind, typeof to === "string" ? [to] : [...to]])
  }
  if (pairs.length > 0) return pairs
  const keys = entries.map(([kind]) => kind)
  return keys.includes(DEFAULT_SIGN_IN.from) && keys.includes(DEFAULT_SIGN_IN.to)
    ? [[DEFAULT_SIGN_IN.from, [DEFAULT_SIGN_IN.to]]]
    : []
}

/** 設定の `subjects.actors` の、主語の並び（表で書いたなら、名前の並び。書いた順） */
function actorSubjectsOf(actors: SubjectsSetting["actors"] | undefined): readonly string[] {
  if (actors === undefined) return []
  if (Array.isArray(actors)) return actors as readonly string[]
  return actorNamesOf(actors).map(([, name]) => name)
}

/**
 * 既定の一覧に、設定の `subjects` を足す（種類ごとに、既定のあとに、書いた順。重なりは 1 つ）。`subjects.actors` を表で
 * 書いたなら、名前を、アクターの主語に足し、表を actorNames に持つ（SPEC 4.12.1 節）
 */
export function subjectListOf(setting: SubjectsSetting | undefined): SubjectList {
  const add = (base: readonly string[], extra: readonly string[] | undefined): string[] => {
    const out = [...base]
    for (const s of extra ?? []) {
      if (!out.some((o) => subjectKey(o) === subjectKey(s))) out.push(s)
    }
    return out
  }
  const actorNames = actorNamesOf(setting?.actors)
  const signIn = signInOf(setting?.actors)
  return {
    actors: add(DEFAULT_SUBJECTS.actors, actorSubjectsOf(setting?.actors)),
    frontend: add(DEFAULT_SUBJECTS.frontend, setting?.frontend),
    backend: add(DEFAULT_SUBJECTS.backend, setting?.backend),
    system: add(DEFAULT_SUBJECTS.system, setting?.system),
    ...(actorNames.length > 0 ? { actorNames } : {}),
    ...(signIn.length > 0 ? { signIn } : {})
  }
}

/** 2 つ以上の種類に書かれた主語（既定を含めて。見つけた順）と、その種類 */
export function subjectConflicts(list: SubjectList): { subject: string; kinds: Kind[] }[] {
  const out: { subject: string; kinds: Kind[] }[] = []
  for (const kind of KINDS) {
    for (const s of list[kind]) {
      const kinds = KINDS.filter((k) => list[k].some((o) => subjectKey(o) === subjectKey(s)))
      if (kinds.length >= 2 && !out.some((o) => subjectKey(o.subject) === subjectKey(s))) {
        out.push({ subject: s, kinds })
      }
    }
  }
  return out
}

/** 英語の形の名前か（ASCII の英数字と `_` だけ。SPEC 4.10 節） */
export function isEnglishName(name: string): boolean {
  return /^[A-Za-z0-9_]+$/.test(name)
}

/**
 * キャメルケースの名前を、語に分ける（SPEC 4.10 節）。切れ目は、小文字（か数字）から大文字へ変わる所と、
 * 大文字の並びのあとに小文字が来る所の、手前。`_` も切れ目（語に含めない）
 */
export function englishWords(name: string): string[] {
  const words: string[] = []
  for (const part of name.split("_")) {
    const m = part.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+|[A-Z]+|[0-9]+/g)
    if (m) words.push(...m)
  }
  return words
}

const isAllUpper = (w: string): boolean => /[A-Z]/.test(w) && w === w.toUpperCase()
const capitalize = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1)

/**
 * キャメルケースの名前を、図に出す文字にする（SPEC 4.10 節）。語を空白でつなぐ。頭の語は、頭を大文字に。
 * ほかは、小文字に。全部が大文字の語（`ID`、`MCP`）は、そのまま。head が false なら、頭の語も、ほかと同じ
 */
export function englishText(name: string, head = true): string {
  return englishWords(name)
    .map((w, i) => (isAllUpper(w) ? w : i === 0 && head ? capitalize(w) : w.toLowerCase()))
    .join(" ")
}

export interface SceneName {
  /**
   * 条件。日本語は、初めの `場合_` の、`_` より前（`アカウントがない場合`）。英語の形は、初めの `_` より前を、
   * 図に出す文字にしたもの（`Account exists`）。無ければ null
   */
  readonly condition: string | null
  /** 条件と `_` を除いた残り。英語の形は、図に出す文字にしたもの（`User clicks sign in button`） */
  readonly body: string
  readonly subject: Subject
  /**
   * 主語の名前。一覧にある主語は、一覧に書いた文字。一覧に無い主語は、名前の中の文字。主語の形が無ければ null
   */
  readonly subjectName: string | null
}

/** 一覧から、主語の種類を引く（`ユーザ`、`user` は "user"、ほかのアクターは "actor"） */
function kindOf(name: string, list: SubjectList): { subject: Subject; listed: string } | null {
  const key = subjectKey(name)
  for (const kind of KINDS) {
    const listed = list[kind].find((s) => subjectKey(s) === key)
    if (listed === undefined) continue
    if (kind === "actors") {
      const user = USER_SUBJECTS.some((s) => subjectKey(s) === key)
      return { subject: user ? "user" : "actor", listed }
    }
    return { subject: kind, listed }
  }
  return null
}

/** シーンの名前を、条件と本体に分け、本体の頭から主語を取る（SPEC 4.1 節、4.10 節） */
export function splitSceneName(key: string, list: SubjectList = DEFAULT_SUBJECTS): SceneName {
  if (isEnglishName(key)) {
    const at = key.indexOf("_")
    const conditionName = at > 0 ? key.slice(0, at) : null
    const bodyName = at > 0 ? key.slice(at + 1) : key
    const head = englishWords(bodyName)[0] ?? null
    const found = head === null ? null : kindOf(head, list)
    return {
      condition: conditionName === null ? null : englishText(conditionName),
      body: englishText(bodyName),
      subject: found !== null ? found.subject : "unknown",
      subjectName: found !== null ? found.listed : head
    }
  }
  const at = key.indexOf(CONDITION_MARK)
  const cut = at + CONDITION_MARK.length - 1
  const condition = at > 0 ? key.slice(0, cut) : null
  const body = at > 0 ? key.slice(cut + 1) : key
  // 一覧の主語のうち、`<主語>は` で始まるもの（長いものを先に）
  const listed = KINDS.flatMap((k) => list[k])
    .filter((s) => body.startsWith(`${s}は`))
    .sort((a, b) => b.length - a.length)[0]
  const found = listed === undefined ? null : kindOf(listed, list)
  if (found !== null) return { condition, body, subject: found.subject, subjectName: found.listed }
  const name = subjectNameOf(body)
  return { condition, body, subject: "unknown", subjectName: name }
}

/**
 * シーンの、動く側（SPEC 8.7 節。言語をまたぐ形）。主語の種類から引く: バックエンドはバックエンド、フロントエンドと
 * `ユーザ`／`user` はフロント、ほかのアクターは、入口（`hasEntry`）があればバックエンド、無ければフロント。システムと、
 * 一覧に無い主語は、決まらない（null。中立の形の読み手は、誤りにする）。中立の形の読み手（Java の骨組みのシーンの分け方）と、
 * 分けた形の behavior の雛形（projects.md の 12 節）が、同じこれで分ける
 */
export function sceneSideOf(subject: Subject, hasEntry: boolean): "frontend" | "backend" | null {
  switch (subject) {
    case "backend":
      return "backend"
    case "actor":
      return hasEntry ? "backend" : "frontend"
    case "frontend":
    case "user":
      return "frontend"
    default:
      return null
  }
}

/**
 * シーンの名前の全部を、図に出す文字にする（入る線の無いシーンの記号の名前。条件を落とさない）。
 * 日本語は、名前のまま。英語の形は、`Account exists, backend starts session`
 */
export function sceneText(key: string): string {
  if (!isEnglishName(key)) return key
  const at = key.indexOf("_")
  if (at <= 0) return englishText(key)
  return `${englishText(key.slice(0, at))}, ${englishText(key.slice(at + 1), false)}`
}

/** アクターとして出す、主語の名前（英語の形は、頭を大文字に。SPEC 4.10 節） */
export function actorNameOf(subjectName: string): string {
  return isEnglishName(subjectName) ? capitalize(subjectName) : subjectName
}

/**
 * 主語の名前（本体の、初めの `は` より前。`PMOは会話に返事をする` → `PMO`）。`は` が無ければ null（SPEC 4.4.1 節）
 */
export function subjectNameOf(body: string): string | null {
  const at = body.indexOf("は")
  return at > 0 ? body.slice(0, at) : null
}

/**
 * 一覧に無い主語（SPEC 4.10 節）。主語ごとに 1 つ、初めて出たユースケースとシーン。並びは、渡した順（ユースケースの
 * 順、シーンの順）で初めて出た順。主語の形の無い名前（日本語の `は` の無い名前）は、含めない
 */
export function unlistedSubjects(
  usecases: readonly UsecaseDef[]
): { subject: string; usecase: UsecaseDef; scene: SceneDef }[] {
  const out: { subject: string; usecase: UsecaseDef; scene: SceneDef }[] = []
  for (const usecase of usecases) {
    for (const scene of usecase.scenes) {
      if (scene.subject !== "unknown") continue
      const name = scene.subjectName ?? null
      if (name === null || out.some((o) => o.subject === name)) continue
      out.push({ subject: name, usecase, scene })
    }
  }
  return out
}

/**
 * 主語がアクターの、goals のシーン（SPEC 4.10 節。`サービスは…`、`ユーザは…`、設定で足したアクター。英語も）。
 * シーンごとに 1 つ。並びは、渡した順（ユースケースの順、シーンの順）。図は、今までどおり（コントロール）
 */
export function goalActorScenes(
  usecases: readonly UsecaseDef[]
): { subject: string; usecase: UsecaseDef; scene: SceneDef }[] {
  const out: { subject: string; usecase: UsecaseDef; scene: SceneDef }[] = []
  for (const usecase of usecases) {
    for (const scene of usecase.scenes) {
      if (scene.course !== "goals") continue
      if (scene.subject !== "user" && scene.subject !== "actor") continue
      const name = scene.subjectName ?? null
      if (name === null) continue
      out.push({ subject: name, usecase, scene })
    }
  }
  return out
}

/** 設定の `architecture`（SPEC 4.10 節、8.2 節）。プロダクトの作り。書かなければ `"standalone"` */
export type Architecture = "client-server" | "standalone"

/** `architecture` に書ける値（書いた順） */
export const ARCHITECTURES: readonly Architecture[] = ["client-server", "standalone"]

/**
 * 名前に書かれた主語の文字（SPEC 4.10 節）。日本語は、一覧に書いた文字（名前の頭と同じ）。英語の形は、条件を除いた名前の、
 * 頭の語（大文字と小文字は、書いたまま）。主語の形が無ければ null
 */
function writtenSubjectOf(scene: SceneDef): string | null {
  if (!isEnglishName(scene.key)) return scene.subjectName ?? null
  const at = scene.key.indexOf("_")
  return englishWords(at > 0 ? scene.key.slice(at + 1) : scene.key)[0] ?? scene.subjectName ?? null
}

/**
 * 主語が、設定の `architecture` と合わないシーン（SPEC 4.10 節）の誤り（`<コース>/<シーン>: <文>`。シーンの順）。
 * client-server では、システムの主語が、standalone では、フロントエンドとバックエンドの主語が、誤り。アクターの主語と、
 * 主語の読めないシーン（一覧に無い主語。別の警告がある）は、言わない。図と雛形の読み方は、変えない
 */
export function architectureErrors(usecase: UsecaseDef, architecture: Architecture): string[] {
  const errors: string[] = []
  for (const scene of usecase.scenes) {
    const written = writtenSubjectOf(scene) ?? ""
    const label = `${scene.course}/${scene.key}`
    if (architecture === "client-server" && scene.subject === "system") {
      errors.push(
        `${label}: the subject "${written}" cannot be used in a product whose architecture is client-server (change it to "フロントエンドは…" or "バックエンドは…")`
      )
    }
    if (
      architecture === "standalone" &&
      (scene.subject === "frontend" || scene.subject === "backend")
    ) {
      errors.push(
        `${label}: the subject "${written}" cannot be used in a product whose architecture is standalone (write architecture: "client-server" in the config, or change it to "システムは…")`
      )
    }
  }
  return errors
}

/** `SignInScenes` → `signIn`。型の名前が `Scenes` で終わらなければ null */
export function usecaseNameOf(typeName: string): string | null {
  const m = /^(.+)Scenes$/.exec(typeName)
  if (!m || m[1] === undefined) return null
  const stem = m[1]
  return stem.charAt(0).toLowerCase() + stem.slice(1)
}
