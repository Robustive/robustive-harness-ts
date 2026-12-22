import { describe, expect, it } from "vitest"
import type { Evidence } from "../src/index.js"

/**
 * 道具が出す型 `Evidence<…>`（SPEC 8.7.1 節）の、型の決まり。型の確かめは `yarn typecheck`（tsc）が流す
 * （`@ts-expect-error` の行が、誤りにならなければ、型の検査が落ちる）。vitest は、ファイルを読み込むだけ
 */

type AccountId = string
type AccountReadAccess = Evidence<"AccountRead", { readonly accountId: AccountId }>
type AccountWriteAccess = AccountReadAccess & Evidence<"AccountWrite">
type Other = Evidence<"Other", { readonly accountId: AccountId }>

const readOnly = (access: AccountReadAccess): AccountId => access.accountId
const writeOnly = (access: AccountWriteAccess): AccountId => access.accountId

/** 作る関数（`as` で作る。道具の決まりでは、作る関数のファイルの中だけで書く） */
const readAccessOf = (accountId: AccountId): AccountReadAccess =>
  ({ accountId }) as AccountReadAccess
const writeAccessOf = (accountId: AccountId): AccountWriteAccess =>
  ({ accountId }) as AccountWriteAccess

describe("Evidence<…>（型だけ）", () => {
  it("書ける証拠は、読める証拠を求める所に渡せる。逆は、渡せない。ふつうの物の文字からは、作れない", () => {
    const read = readAccessOf("a-1")
    const write = writeAccessOf("a-1")
    expect(readOnly(read)).toBe("a-1")
    // 書ける証拠は、読める証拠でもある
    expect(readOnly(write)).toBe("a-1")
    // @ts-expect-error 読める証拠は、書ける証拠を求める所に渡せない
    writeOnly(read)
    // @ts-expect-error ふつうの物の文字からは、作れない
    const plain: AccountReadAccess = { accountId: "a-1" }
    // @ts-expect-error 名前の違う証拠は、項目が同じでも、渡せない
    readOnly({ accountId: "a-1" } as Other)
    expect(plain.accountId).toBe("a-1")
    // 印は、実行時には、残らない（作る関数は、項目だけの物を返す）
    expect(Object.getOwnPropertySymbols(write)).toEqual([])
  })
})
