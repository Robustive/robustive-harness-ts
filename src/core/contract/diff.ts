/**
 * `check` が、置いてある中立の形と道具が持つ層を、作り直したものと比べて、違いを言うための、小さな道具（SPEC 8.7 節）。
 * 文の処理だけ（Node にも、コンパイラにも寄らない）
 */

/** 2 つの文字の、違う所（前と後ろの同じ行を除いた、真ん中）を、行の番号つきで言う */
export function describeDifference(committed: string, generated: string, limit = 20): string[] {
  const a = committed.split("\n")
  const b = generated.split("\n")
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++
  }
  const removed = a.slice(head, a.length - tail)
  const added = b.slice(head, b.length - tail)
  const count = (n: number): string => `${n} line${n === 1 ? "" : "s"}`
  const show = (lines: readonly string[], mark: string): string[] => [
    ...lines.slice(0, limit).map((line, i) => `  ${mark} ${head + i + 1}: ${line}`),
    ...(lines.length > limit
      ? [
          `  ${mark} … ${lines.length - limit} more ${lines.length - limit === 1 ? "line" : "lines"}`
        ]
      : [])
  ]
  return [
    `differs from line ${head + 1} (committed ${count(removed.length)} → regenerated ${count(added.length)})`,
    ...show(removed, "-"),
    ...show(added, "+")
  ]
}

type Json = unknown

const isRecord = (value: Json): value is Record<string, Json> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const listOf = (value: Json): Json[] => (Array.isArray(value) ? (value as Json[]) : [])

/** 中立の形を、ユースケース、シーン、入口、指示、名前つきの型ごとの文字にする（違う所の名前を言うため） */
function parts(contract: Json): Map<string, string> {
  const out = new Map<string, string>()
  if (!isRecord(contract)) return out
  for (const domain of listOf(contract.domains)) {
    if (!isRecord(domain)) continue
    for (const usecase of listOf(domain.usecases)) {
      if (!isRecord(usecase)) continue
      const label = `${String(domain.name)}.${String(usecase.name)}`
      const { courses, endpoints, ...head } = usecase
      out.set(label, JSON.stringify(head))
      if (endpoints !== undefined) out.set(`${label}.endpoints`, JSON.stringify(endpoints))
      for (const [course, scenes] of Object.entries(isRecord(courses) ? courses : {})) {
        for (const scene of listOf(scenes)) {
          const name = isRecord(scene) ? String(scene.name) : "?"
          out.set(`${label}.${course}.${name}`, JSON.stringify(scene))
        }
      }
    }
  }
  out.set("directive", JSON.stringify(contract.directive))
  const actors = contract.actors
  if (isRecord(actors)) {
    out.set("actors.kinds", JSON.stringify(actors.kinds))
    const table = isRecord(actors.authorization) ? actors.authorization : {}
    for (const row of listOf(table.usecases)) {
      if (!isRecord(row)) continue
      out.set(
        `actors.authorization.${String(row.domain)}.${String(row.usecase)}`,
        JSON.stringify(row.allowed)
      )
    }
  }
  out.set("formatVersion", JSON.stringify(contract.formatVersion))
  for (const [name, schema] of Object.entries(isRecord(contract.$defs) ? contract.$defs : {})) {
    out.set(`$defs.${name}`, JSON.stringify(schema))
  }
  return out
}

/** ユースケースごとの、フロントの中だけか（`<ドメイン>.<ユースケース>` → frontendOnly） */
function frontendOnlyFlags(contract: Json): Map<string, boolean> {
  const out = new Map<string, boolean>()
  if (!isRecord(contract)) return out
  for (const domain of listOf(contract.domains)) {
    if (!isRecord(domain)) continue
    for (const usecase of listOf(domain.usecases)) {
      if (isRecord(usecase) && typeof usecase.frontendOnly === "boolean") {
        out.set(`${String(domain.name)}.${String(usecase.name)}`, usecase.frontendOnly)
      }
    }
  }
  return out
}

/**
 * 違う所の名前（足された、消えた、変わった、ユースケース、シーン、入口、名前つきの型）。置いてあるものが JSON として
 * 読めなければ、空
 */
export function describeContractDifference(committed: string, generated: string): string[] {
  let before: Json
  try {
    before = JSON.parse(committed)
  } catch {
    return []
  }
  const after = JSON.parse(generated) as Json
  const a = parts(before)
  const b = parts(after)
  const lines: string[] = []
  // 言語をまたぐものから、フロントの中だけに変わったユースケースは、Java から黙って消えるので、先に、はっきり言う
  const wasFrontendOnly = frontendOnlyFlags(before)
  for (const [label, frontendOnly] of frontendOnlyFlags(after)) {
    if (frontendOnly && wasFrontendOnly.get(label) === false) {
      lines.push(
        `leaves the backend: ${label} (changed from crossing languages to frontend only; it has no backend scenes, so its Java scene types and behavior go away)`
      )
    }
  }
  for (const [key, value] of b) {
    if (!a.has(key)) lines.push(`added: ${key}`)
    else if (a.get(key) !== value) lines.push(`changed: ${key}`)
  }
  for (const key of a.keys()) if (!b.has(key)) lines.push(`removed: ${key}`)
  return lines
}
