import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { run, type Io } from "../src/command.js"
import {
  FORMAT_VERSION,
  parseContract,
  validateContract,
  type SceneContract
} from "../src/core/contract/format.js"
import { declaredJavaClasses, declaredJavaInterfaces } from "../src/core/contract/javaTokens.js"
import { writeJava } from "../src/core/contract/javaWrite.js"
import { evidenceHolderName } from "../src/read/contract/read.js"
import { linkTool, ROOT } from "./helpers.js"

/**
 * 証拠の型（`Evidence<…>`。SPEC 8.7.1 節。decisions/044）: 中立の形の読み手、中立の形、Java の書き手、scaffold と check。
 * 見本のアプリ（examples/app-java。src/domain/models/memberEvidence.ts に MemberReadAccess）を写して流す
 */

const EXAMPLE = join(ROOT, "examples", "app-java")
const dir = mkdtempSync(join(tmpdir(), "robustive-evidence-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
let count = 0

const EVIDENCE_TS = "src/domain/models/memberEvidence.ts"
const BORROW_TS = "src/domain/usecases/lending/borrowBook.ts"
const BORROW_BEHAVIOR_TS = "src/implementation/shared/behaviors/lending/borrowBook.behavior.ts"
const MODELS = "java/domain/src/generated/java/example/library/domain/models"
const HOLDER = "java/domain/src/main/java/example/library/domain/models/MemberEvidence.java"

/** 見本の定義と TypeScript を写す（中立の形、Java、図は写さない） */
function setup(): string {
  const d = join(dir, `case${++count}`)
  cpSync(EXAMPLE, d, {
    recursive: true,
    filter: (src) => {
      const rel = relative(EXAMPLE, src)
      return !["contract", "java", "diagrams"].some((x) => rel === x || rel.startsWith(`${x}/`))
    }
  })
  linkTool(d)
  return d
}

function write(path: string, text: string): void {
  mkdirSync(join(path, ".."), { recursive: true })
  writeFileSync(path, text)
}

function edit(path: string, from: string | RegExp, to: string): void {
  const text = readFileSync(path, "utf8")
  const next = text.replace(from, to)
  if (next === text) throw new Error(`置き換える所が無い: ${String(from)}`)
  writeFileSync(path, next)
}

function runIn(d: string, args: readonly string[]) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: Io = {
    stdout: (t) => stdout.push(t),
    stderr: (t) => stderr.push(t),
    now: () => "2026-12-22 00:00 +09:00",
    git: () => null,
    cwd: () => d
  }
  const code = run(args, io)
  return { code, out: stdout.join(""), err: stderr.join("") }
}

const scaffold = (d: string) => runIn(d, ["scaffold"])
const contractOf = (d: string): SceneContract =>
  parseContract(readFileSync(join(d, "contract/scenes.json"), "utf8"))
const read = (d: string, p: string): string => readFileSync(join(d, p), "utf8")

/** 証拠の型のファイルを、書き直す（見本の MemberReadAccess に、親子と、項目の無いものを足す） */
const HIERARCHY = `import type { Evidence } from "@robustive/robustive-harness-ts"
import type { MemberId } from "@domain/models/book"

export type MemberReadAccess = Evidence<"MemberRead", { readonly memberId: MemberId }>
/** 書ける証拠は、読める証拠でもある */
export type MemberWriteAccess = MemberReadAccess &
  Evidence<"MemberWrite", { readonly note?: string; readonly tags: readonly { readonly label: string }[] }>
export type Admin = Evidence<"Admin">
export type Super = MemberWriteAccess & Admin & Evidence<"Super">
`

/** 予約のシーンの証拠の項目の型を、替える */
function useEvidence(d: string, type: string): void {
  edit(join(d, BORROW_TS), "member: MemberReadAccess", `member: ${type}`)
  edit(join(d, BORROW_TS), "import type { MemberReadAccess } from", `import type { ${type} } from`)
}

describe("中立の形の読み手（証拠の型。SPEC 8.7.1 節）", () => {
  it("見本: Evidence<…> で書いた名前つきの型を、証拠の型として読む（印の項目は除く。手書きのクラスは、ファイルの名前から）", () => {
    const d = setup()
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const contract = contractOf(d)
    expect(contract.formatVersion).toBe(FORMAT_VERSION)
    expect(contract.evidences).toEqual({
      MemberReadAccess: {
        holder: "MemberEvidence",
        definedAt: { file: EVIDENCE_TS },
        marks: ["MemberRead"],
        extends: []
      }
    })
    expect(contract.$defs.MemberReadAccess).toMatchObject({
      type: "object",
      properties: { memberId: { $ref: "#/$defs/MemberId" } },
      required: ["memberId"]
    })
    // 置ける所: 入口の無いバックエンドのシーンの値
    const lending = contract.domains.find((x) => x.name === "lending")
    const borrow = lending?.usecases.find((u) => u.name === "borrowBook")
    expect(JSON.stringify(borrow)).toContain('"member":{"$ref":"#/$defs/MemberReadAccess"')
  })

  it("含む関係: 印の集まりが真に含むもののうち、じかの親を extends にする。交わりに書いた親も読む。項目の無い証拠も載る", () => {
    const d = setup()
    write(join(d, EVIDENCE_TS), HIERARCHY)
    useEvidence(d, "Super")
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    const { evidences, $defs } = contractOf(d)
    expect(Object.keys(evidences)).toEqual([
      "Admin",
      "MemberReadAccess",
      "MemberWriteAccess",
      "Super"
    ])
    expect(evidences.MemberWriteAccess).toMatchObject({
      marks: ["MemberRead", "MemberWrite"],
      extends: ["MemberReadAccess"]
    })
    expect(evidences.Super).toMatchObject({
      marks: ["Admin", "MemberRead", "MemberWrite", "Super"],
      extends: ["Admin", "MemberWriteAccess"]
    })
    // 項目の無い証拠も、名前で指す（その場に置かない）
    expect($defs.Admin).toEqual({
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false
    })
    // 子の項目は、親の項目を含めた全部
    expect(Object.keys(($defs.Super as { properties: object }).properties)).toEqual([
      "memberId",
      "note",
      "tags"
    ])
  })

  it("置けない所（入口の値、入口のあるシーン、フロントエンドのシーン、goals。項目の奥も）は、どのシーンの、どの項目かを言って 1", () => {
    const d = setup()
    const borrow = join(d, BORROW_TS)
    edit(
      borrow,
      "ユーザは本を借りる: withValues<{ bookId: BookId }>(),",
      "ユーザは本を借りる: withValues<{ bookId: BookId; who: MemberReadAccess }>(),"
    )
    edit(
      borrow,
      "バックエンドは貸し出しを記録する: withValues<{ bookId: BookId }>()",
      "バックエンドは貸し出しを記録する: withValues<{ bookId: BookId; detail: { list: MemberReadAccess[] } }>()"
    )
    edit(
      borrow,
      "フロントエンドは貸し出しを表示する: withValues<{ loan: Loan }>(),",
      "フロントエンドは貸し出しを表示する: withValues<{ loan: Loan; holder: Holder }>(),"
    )
    edit(
      borrow,
      "export const BorrowBookScenes",
      "type Holder = { access: MemberReadAccess | null }\nexport const BorrowBookScenes"
    )
    const behavior = join(d, BORROW_BEHAVIOR_TS)
    edit(
      behavior,
      "      bookId: string\n",
      "      bookId: string\n      access: MemberReadAccess\n"
    )
    edit(behavior, /^/, 'import type { MemberReadAccess } from "@domain/models/memberEvidence"\n')
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(existsSync(join(d, "contract/scenes.json"))).toBe(false)
    const head =
      "evidence types cannot be placed where values cross the language boundary (MemberReadAccess; "
    const tail =
      "); put evidence in the values of backend scenes with no entry point, or in the directive (make it where permissions are checked; SPEC 8.7.1)"
    expect(r.err).toContain(
      "[ERROR]: types that cannot be turned into Java, or name problems (4):\n"
    )
    expect(r.err).toContain(
      `${head}values of frontend scenes${tail} — lending.borrowBook.basics.ユーザは本を借りる (field who)\n`
    )
    expect(r.err).toContain(
      `${head}values of scenes with an entry point (an entry point only checks the shape of the incoming values; it cannot make evidence)${tail} — lending.borrowBook.basics.バックエンドは貸し出しを記録する (field detail.list[])\n`
    )
    expect(r.err).toContain(
      `${head}goals values go to the frontend${tail} — lending.borrowBook.goals.フロントエンドは貸し出しを表示する (field holder.access)\n`
    )
    expect(r.err).toContain(
      `${BORROW_BEHAVIOR_TS}:14: ${head}entry point values (values from outside)${tail} — lending.borrowBook.endpoints.バックエンドは貸し出しを記録する (field access)\n`
    )
  })

  it("指示には、置ける", () => {
    const d = setup()
    edit(
      join(d, "src/domain/usecases/directive.ts"),
      /^/,
      'import type { MemberReadAccess } from "@domain/models/memberEvidence"\n'
    )
    edit(
      join(d, "src/domain/usecases/directive.ts"),
      "startSession: { memberId: MemberId }",
      "startSession: { memberId: MemberId; access: MemberReadAccess }"
    )
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
  })

  it("自前の unique symbol の印は、今までどおり止まり、直し方（Evidence<…> で書く）を言う。名前を付けない Evidence<…> は、使う所で言う", () => {
    const d = setup()
    write(
      join(d, EVIDENCE_TS),
      `import type { MemberId } from "@domain/models/book"
import type { Evidence } from "@robustive/robustive-harness-ts"

declare const memberReadMark: unique symbol
export type MemberReadAccess = { readonly memberId: MemberId } & { readonly [memberReadMark]: true }
export type Inline = { readonly x: Evidence<"X", { readonly a: string }> }
`
    )
    edit(join(d, BORROW_TS), "member: MemberReadAccess", "member: MemberReadAccess; inline: Inline")
    edit(
      join(d, BORROW_TS),
      "import type { MemberReadAccess } from",
      "import type { Inline, MemberReadAccess } from"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `  ${EVIDENCE_TS}:5: the field [memberReadMark] has a symbol key, which cannot be turned into Java; write evidence types with Evidence<…> from @robustive/robustive-harness-ts (import type { Evidence } from "@robustive/robustive-harness-ts"; export type X = Evidence<"<mark name>", { <fields> }>; SPEC 8.7.1) — named type MemberReadAccess`
    )
    expect(r.err).toContain(
      `  ${EVIDENCE_TS}:6: an evidence type (Evidence<…>) is written without a name (field [evidenceMark]); `
    )
    // 道具の中の道を、言わない
    expect(r.err).not.toContain("evidence.ts:")
  })

  it("同じ印の集まりの証拠の型、型と同じ名前の手書きのクラス、ファイルの名前が同じ別のファイルは、誤り", () => {
    const d = setup()
    renameSync(join(d, EVIDENCE_TS), join(d, "src/domain/models/memberReadAccess.ts"))
    write(
      join(d, "src/domain/models/memberReadAccess.ts"),
      `import type { MemberId } from "@domain/models/book"
import type { Evidence } from "@robustive/robustive-harness-ts"
export type MemberReadAccess = Evidence<"MemberRead", { readonly memberId: MemberId }>
export type Twin = Evidence<"MemberRead">
export type Holder = { readonly twin: Twin }
`
    )
    edit(join(d, BORROW_TS), "@domain/models/memberEvidence", "@domain/models/memberReadAccess")
    edit(join(d, BORROW_TS), "member: MemberReadAccess", "member: MemberReadAccess; h: Holder")
    edit(
      join(d, BORROW_TS),
      "import type { MemberReadAccess } from",
      "import type { Holder, MemberReadAccess } from"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "the named type MemberReadAccess has the same name as the hand-written evidence class (from src/domain/models/memberReadAccess.ts) (give the type or the file a different name)"
    )
    expect(r.err).toContain(
      "has the same set of marks as the evidence type MemberReadAccess (MemberRead); give the marks different names — named type Twin"
    )
  })

  it("手書きのクラスの名前は、ファイルの名前のパスカルケース", () => {
    expect(evidenceHolderName("src/domain/models/accountEvidence.ts")).toBe("AccountEvidence")
    expect(evidenceHolderName("chat-master-run_evidence.ts")).toBe("ChatMasterRunEvidence")
  })
})

describe("中立の形（evidences）", () => {
  const example = (): Record<string, unknown> =>
    JSON.parse(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8")) as Record<
      string,
      unknown
    >

  it("名前は $defs の物を指す。印は文字の順。親は、印を真に含む証拠の型", () => {
    const value = example()
    expect(validateContract(value)).toEqual([])
    const broken = structuredClone(value) as {
      evidences: Record<string, Record<string, unknown>>
    }
    broken.evidences.Ghost = {
      holder: "X",
      definedAt: { file: "x.ts" },
      marks: ["B", "A"],
      extends: ["MemberReadAccess"]
    }
    const problems = validateContract(broken)
    expect(problems).toContain("evidences.Ghost: no object with the same name in $defs")
    expect(problems).toContain(
      "evidences.Ghost.marks: not in string order, or the same mark appears twice"
    )
    expect(problems).toContain(
      "evidences.Ghost.extends: does not properly contain the marks of MemberReadAccess"
    )
    const without = structuredClone(value)
    delete without.evidences
    expect(validateContract(without)).toContain('the root: no key "evidences"')
  })
})

describe("Java の書き手（証拠の型。SPEC 8.7.1 節）", () => {
  it("見本: sealed な interface（道具が持つ層）と、手書きのクラスの骨組み（private のコンストラクタ、作る関数のガワ、実装）", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    expect(read(d, `${MODELS}/MemberReadAccess.java`)).toBe(
      [
        "// 生成物。手で直さない（robustive scaffold で作り直す）。定義: contract/scenes.json（evidences.MemberReadAccess）",
        "package example.library.domain.models;",
        "",
        "/** 会員を確かめた証拠（バックエンドが、アクターから会員を引いて確かめた所だけが作る）。項目は、確かめた会員の id */",
        "public sealed interface MemberReadAccess permits MemberEvidence.MemberReadAccessValue {",
        "  MemberId memberId();",
        "}",
        ""
      ].join("\n")
    )
    const holder = read(d, HOLDER)
    expect(holder).toContain(
      "public final class MemberEvidence {\n\n  private MemberEvidence() {}\n"
    )
    expect(holder).toContain(
      '  public static MemberReadAccess memberReadAccessOf() {\n    throw new NotImplementedYet("MemberEvidence.memberReadAccessOf");\n  }\n'
    )
    expect(holder).toContain(
      [
        "  static final class MemberReadAccessValue implements MemberReadAccess {",
        "    private final MemberId memberId;",
        "",
        "    private MemberReadAccessValue(MemberId memberId) {",
        "      this.memberId = memberId;",
        "    }",
        "",
        "    @Override",
        "    public MemberId memberId() {",
        "      return memberId;",
        "    }",
        "",
        "    @Override",
        "    public boolean equals(Object other) {",
        "      return other instanceof MemberReadAccessValue that",
        "          && Objects.equals(this.memberId, that.memberId);",
        "    }",
        "",
        "    @Override",
        "    public int hashCode() {",
        "      return Objects.hash(memberId);",
        "    }",
        "",
        "    @Override",
        "    public String toString() {",
        '      return "MemberReadAccess[memberId=" + memberId + "]";',
        "    }",
        "  }"
      ].join("\n")
    )
    // 項目があれば、Objects を読み込む
    expect(holder).toContain("import java.util.Objects;\n")
    expect(holder).toContain(
      "作る関数の引数と中身は、プロダクトが書く。証拠を作れるのは、このファイルの中だけ"
    )
    // シーンの値の record に、証拠の interface が出る
    const usecase = read(
      d,
      "java/domain/src/generated/java/example/library/domain/usecases/lending/BorrowBookUsecase.java"
    )
    expect(usecase).toContain("import example.library.domain.models.MemberReadAccess;\n")
    expect(usecase).toContain("MemberReadAccess member")
    // 道具が持つ層に、証拠の型の record は作らない
    expect(read(d, `${MODELS}/MemberReadAccess.java`)).not.toContain("record MemberReadAccess")
  })

  it("permits は、じかの子の interface（名前の順）と <手書きのクラス>.<型>Value。extends は、じかの親。実装は、親の項目も全部", () => {
    const d = setup()
    write(join(d, EVIDENCE_TS), HIERARCHY)
    useEvidence(d, "Super")
    expect(scaffold(d).code).toBe(0)
    expect(read(d, `${MODELS}/MemberReadAccess.java`)).toContain(
      "public sealed interface MemberReadAccess\n    permits MemberWriteAccess, MemberEvidence.MemberReadAccessValue {\n  MemberId memberId();\n}\n"
    )
    expect(read(d, `${MODELS}/MemberWriteAccess.java`)).toContain(
      [
        "public sealed interface MemberWriteAccess extends MemberReadAccess",
        "    permits Super, MemberEvidence.MemberWriteAccessValue {",
        "  record TagsItem(String label) {}",
        "",
        "  String note();",
        "  List<MemberWriteAccess.TagsItem> tags();",
        "}"
      ].join("\n")
    )
    expect(read(d, `${MODELS}/Admin.java`)).toContain(
      "public sealed interface Admin permits Super, MemberEvidence.AdminValue {}\n"
    )
    expect(read(d, `${MODELS}/Super.java`)).toContain(
      "public sealed interface Super extends Admin, MemberWriteAccess permits MemberEvidence.SuperValue {}\n"
    )
    const holder = read(d, HOLDER)
    // 並びは、証拠の型の名前の順
    const order = ["adminOf", "memberReadAccessOf", "memberWriteAccessOf", "superOf"].map((f) =>
      holder.indexOf(`${f}()`)
    )
    expect(order.every((at, i) => at > 0 && (i === 0 || at > (order[i - 1] as number)))).toBe(true)
    // 項目の無い証拠は、同じクラスなら等しい（hashCode は 0、toString は <型>[]）
    expect(holder).toContain(
      [
        "  static final class AdminValue implements Admin {",
        "    private AdminValue() {}",
        "",
        "    @Override",
        "    public boolean equals(Object other) {",
        "      return other instanceof AdminValue;",
        "    }",
        "",
        "    @Override",
        "    public int hashCode() {",
        "      return 0;",
        "    }",
        "",
        "    @Override",
        "    public String toString() {",
        '      return "Admin[]";',
        "    }",
        "  }",
        ""
      ].join("\n")
    )
    // 項目がいくつもあれば、すべてを比べる
    expect(holder).toContain(
      [
        "    @Override",
        "    public boolean equals(Object other) {",
        "      return other instanceof SuperValue that",
        "          && Objects.equals(this.memberId, that.memberId)",
        "          && Objects.equals(this.note, that.note)",
        "          && Objects.equals(this.tags, that.tags);",
        "    }",
        "",
        "    @Override",
        "    public int hashCode() {",
        "      return Objects.hash(memberId, note, tags);",
        "    }",
        "",
        "    @Override",
        "    public String toString() {",
        '      return "Super[memberId=" + memberId + ", note=" + note + ", tags=" + tags + "]";',
        "    }"
      ].join("\n")
    )
    expect(holder).toContain(
      "    private SuperValue(MemberId memberId, String note, List<MemberWriteAccess.TagsItem> tags) {\n"
    )
  })

  it("同じ中立の形からは、1 バイトも違わない（evidences の並びを入れ替えても）", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const target = {
      layout: {
        domainGenerated: "g",
        domainMain: "m",
        implementationGenerated: "ig",
        implementationMain: "im",
        implementationTest: "it"
      },
      basePackage: "example.library",
      runtimePackage: "io.github.robustive",
      contractFile: "contract/scenes.json"
    }
    const a = writeJava(contract, target)
    const b = writeJava({ ...contract, evidences: { ...contract.evidences } }, target)
    expect(a).toEqual(b)
    if (!a.ok) throw new Error(a.problems.join("\n"))
    const holder = a.files.find((f) => f.path.endsWith("/MemberEvidence.java"))
    expect(holder).toMatchObject({
      path: "m/example/library/domain/models/MemberEvidence.java",
      kind: "skeleton",
      usecase: null
    })
    expect(holder?.requiredClasses?.map((c) => c.name)).toEqual(["MemberReadAccessValue"])
    // 足りない実装を言う形は、要る import を 1 行で添え、equals、hashCode、toString も持つ
    const shell = holder?.requiredClasses?.[0]?.shell ?? []
    expect(shell[0]).toBe("// import java.util.Objects; が要る")
    expect(shell).toContain("  public boolean equals(Object other) {")
    expect(shell).toContain("  public int hashCode() {")
    expect(shell).toContain("  public String toString() {")
  })

  it("項目の無い証拠だけなら、Objects を読み込まない（足りない実装を言う形にも、import の注釈を出さない）", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const empty = {
      ...contract,
      $defs: {
        ...contract.$defs,
        MemberReadAccess: { ...contract.$defs.MemberReadAccess, properties: {}, required: [] }
      }
    } as SceneContract
    const result = writeJava(empty, {
      layout: {
        domainGenerated: "g",
        domainMain: "m",
        implementationGenerated: "ig",
        implementationMain: "im",
        implementationTest: "it"
      },
      basePackage: "example.library",
      runtimePackage: "io.github.robustive",
      contractFile: "contract/scenes.json"
    })
    if (!result.ok) throw new Error(result.problems.join("\n"))
    const holder = result.files.find((f) => f.path.endsWith("/MemberEvidence.java"))
    expect(holder?.content).not.toContain("Objects")
    expect(holder?.content).toContain(
      [
        "  static final class MemberReadAccessValue implements MemberReadAccess {",
        "    private MemberReadAccessValue() {}",
        "",
        "    @Override",
        "    public boolean equals(Object other) {",
        "      return other instanceof MemberReadAccessValue;",
        "    }",
        "",
        "    @Override",
        "    public int hashCode() {",
        "      return 0;",
        "    }",
        "",
        "    @Override",
        "    public String toString() {",
        '      return "MemberReadAccess[]";',
        "    }",
        "  }"
      ].join("\n")
    )
    expect(holder?.requiredClasses?.[0]?.shell[0]).toBe(
      "/** {@link MemberReadAccess} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */"
    )
  })
})

describe("scaffold と check（証拠の型の、手書きのクラス）", () => {
  it("もうある手書きのクラスは書き換えず、定義に足した証拠の型の、足りない実装を言う（0）", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    const before = read(d, HOLDER)
    write(join(d, EVIDENCE_TS), HIERARCHY)
    useEvidence(d, "MemberWriteAccess")
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(read(d, HOLDER)).toBe(before)
    const shown = relative(process.cwd(), join(d, HOLDER))
    expect(r.out).toContain(
      [
        `      [exists]: ${shown}`,
        "            [missing]: missing evidence implementations (add them to this class, with their factory functions):",
        "              // import java.util.Objects; が要る",
        "              /** {@link MemberWriteAccess} の実装（作れるのは、このファイルの中だけ。コンストラクタは private のまま） */",
        "              static final class MemberWriteAccessValue implements MemberWriteAccess {",
        "                private final MemberId memberId;"
      ].join("\n")
    )
    expect(r.out).toMatch(/\[scaffold\] 0, \[missing\] 1\n/)
    // 足りていれば、言わない
    edit(
      join(d, HOLDER),
      /\n}\n$/,
      "\n  // 足した\n  static final class MemberWriteAccessValue {}\n}\n"
    )
    const again = scaffold(d)
    expect(again.out).not.toContain("[missing]: missing evidence implementations")
    expect(again.out).toMatch(/\[scaffold\] 0\n/)
  })

  it("注釈と文字の中の見かけは、宣言と見ない", () => {
    expect(
      declaredJavaClasses(
        '// class A\n/* class B */ String s = "class C"; Object o = X.class; record D() {} final class E {}'
      )
    ).toEqual(new Set(["D", "E"]))
  })

  it("check: 手書きのクラスが無ければ、言って 1。scaffold を流せば、合う", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    expect(runIn(d, ["check"]).code).toBe(0)
    rmSync(join(d, HOLDER))
    const r = runIn(d, ["check"])
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      `[ERROR]: missing skeletons:\n  missing: ${relative(process.cwd(), join(d, HOLDER))}\n`
    )
    expect(r.err).toContain("[HINT]: run robustive scaffold\n")
  })

  it("domain の生成物と同じ名前の手書きのファイルは、言って 1", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    write(
      join(d, "java/domain/src/main/java/example/library/domain/models/MemberId.java"),
      "// 手書き\n"
    )
    const r = scaffold(d)
    expect(r.code).toBe(1)
    expect(r.err).toContain(
      "  hand-written: " +
        relative(
          process.cwd(),
          join(d, "java/domain/src/main/java/example/library/domain/models/MemberId.java")
        )
    )
  })

  it("設定の code.java.domainMain に、手書きのクラスを作る", () => {
    const d = setup()
    edit(
      join(d, "robustive.config.ts"),
      'java: { basePackage: "example.library" }',
      'java: { basePackage: "example.library", domainMain: "java/hand/domain" }'
    )
    expect(scaffold(d).code).toBe(0)
    expect(
      existsSync(join(d, "java/hand/domain/example/library/domain/models/MemberEvidence.java"))
    ).toBe(true)
    expect(existsSync(join(d, HOLDER))).toBe(false)
    edit(join(d, "robustive.config.ts"), 'domainMain: "java/hand/domain"', "domainMain: 1")
    const r = scaffold(d)
    expect(r.code).toBe(2)
    expect(r.err).toContain("domainMain")
  })
})

/** 手書きの、シーンに出ない証拠（MemberEvidence の中。道具の作る MemberReadAccess を含む） */
const NESTED_CHILD = `
  public sealed interface MemberWriteAccess extends MemberReadAccess
      permits MemberWriteAccessValue {}

  static final class MemberWriteAccessValue implements MemberWriteAccess {
    private final MemberId memberId;

    private MemberWriteAccessValue(MemberId memberId) {
      this.memberId = memberId;
    }

    @Override
    public MemberId memberId() {
      return memberId;
    }
  }
}
`

/** 手書きのクラスの終わりの「}」の前に、文を足す */
function appendToHolder(d: string, text: string): void {
  const path = join(d, HOLDER)
  const current = readFileSync(path, "utf8")
  writeFileSync(path, current.replace(/}\n$/, text))
}

describe("手書きの子を、生成物の permits につなぐ（SPEC 8.7.1 節）", () => {
  it("読む所: ファイルの頭と、クラス（か interface）のじかの中の interface。extends は書いたとおり。注釈と文字の中は読まない", () => {
    const text = [
      "package example.library.domain.models;",
      "// interface Comment extends MemberReadAccess {}",
      "/* public interface Block extends MemberReadAccess {} */",
      "public sealed interface Top extends example.library.domain.models.MemberReadAccess, Map<String, List<X>>",
      "    permits A, B {}",
      "public final class Holder {",
      '  String s = "interface InString extends MemberReadAccess {}";',
      "  public interface Inner<T extends Comparable<T>> extends MemberReadAccess {}",
      "  public @interface Mark {}",
      "  static final class Nested {",
      "    interface Deep extends MemberReadAccess {}",
      "  }",
      "  void run() { Object o = Holder.class; }",
      "  interface Plain {}",
      "}",
      "record R() { interface InRecord extends MemberReadAccess {} }"
    ].join("\n")
    expect(declaredJavaInterfaces(text)).toEqual([
      { name: "Top", extends: ["example.library.domain.models.MemberReadAccess", "Map"] },
      { name: "Holder.Inner", extends: ["MemberReadAccess"] },
      { name: "Holder.Plain", extends: [] }
    ])
  })

  it("クラスの中の手書きの子は <外のクラス>.<名前>、ファイルの頭のものは <名前> で、Value の前に、名前の順で足す", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    appendToHolder(d, NESTED_CHILD)
    write(
      join(d, "java/domain/src/main/java/example/library/domain/models/AuditAccess.java"),
      [
        "package example.library.domain.models;",
        "",
        "public non-sealed interface AuditAccess extends example.library.domain.models.MemberReadAccess {}",
        ""
      ].join("\n")
    )
    // 道具の作る証拠でない interface を extends するもの、下のフォルダのものは、拾わない
    write(
      join(d, "java/domain/src/main/java/example/library/domain/models/Other.java"),
      "package example.library.domain.models;\n\npublic interface Other extends Comparable<Other> {}\n"
    )
    write(
      join(d, "java/domain/src/main/java/example/library/domain/models/sub/Below.java"),
      "package example.library.domain.models.sub;\n\npublic interface Below extends example.library.domain.models.MemberReadAccess {}\n"
    )
    const r = scaffold(d)
    expect(r.err).toBe("")
    expect(r.code).toBe(0)
    expect(read(d, `${MODELS}/MemberReadAccess.java`)).toContain(
      [
        "public sealed interface MemberReadAccess",
        "    permits AuditAccess, MemberEvidence.MemberWriteAccess, MemberEvidence.MemberReadAccessValue {",
        "  MemberId memberId();",
        "}",
        ""
      ].join("\n")
    )
    // 中立の形は、変えない（TypeScript だけから作る）
    expect(Object.keys(contractOf(d).evidences)).toEqual(["MemberReadAccess"])
  })

  it("手書きの子を足したあと、scaffold を流す前は check が 1。流したあとは 0。2 度流しても、1 バイトも違わない", () => {
    const d = setup()
    expect(scaffold(d).code).toBe(0)
    expect(runIn(d, ["check"]).code).toBe(0)
    appendToHolder(d, NESTED_CHILD)
    const before = runIn(d, ["check"])
    expect(before.code).toBe(1)
    expect(before.err).toContain(
      "[ERROR]: the Java layer owned by the tool differs from the current definitions:\n"
    )
    expect(before.err).toContain(
      `  differs: ${relative(process.cwd(), join(d, MODELS, "MemberReadAccess.java"))}\n`
    )
    expect(before.err).toContain("[HINT]: run robustive scaffold\n")
    expect(scaffold(d).code).toBe(0)
    const once = read(d, `${MODELS}/MemberReadAccess.java`)
    expect(once).toContain("MemberEvidence.MemberWriteAccess, MemberEvidence.MemberReadAccessValue")
    expect(runIn(d, ["check"]).code).toBe(0)
    expect(scaffold(d).code).toBe(0)
    expect(read(d, `${MODELS}/MemberReadAccess.java`)).toBe(once)
  })

  it("書き手: 手書きの interface の extends に、道具の作る証拠の名前（短い名前か、完全な名前）があるときだけ足す", () => {
    const contract = parseContract(readFileSync(join(EXAMPLE, "contract/scenes.json"), "utf8"))
    const target = {
      layout: {
        domainGenerated: "g",
        domainMain: "m",
        implementationGenerated: "ig",
        implementationMain: "im",
        implementationTest: "it"
      },
      basePackage: "example.library",
      runtimePackage: "io.github.robustive",
      contractFile: "contract/scenes.json"
    }
    const result = writeJava(contract, target, undefined, [
      { name: "Z.Child", extends: ["MemberReadAccess"] },
      { name: "Full", extends: ["example.library.domain.models.MemberReadAccess"] },
      { name: "Wrong", extends: ["other.MemberReadAccess", "MemberId"] },
      { name: "Z.Child", extends: ["MemberReadAccess"] }
    ])
    if (!result.ok) throw new Error(result.problems.join("\n"))
    const file = result.files.find(
      (f) => f.path === "g/example/library/domain/models/MemberReadAccess.java"
    )
    expect(file?.content).toContain(
      "public sealed interface MemberReadAccess\n    permits Full, Z.Child, MemberEvidence.MemberReadAccessValue {\n"
    )
  })
})
