/** 画面（バウンダリ）の一覧（SPEC 4.6 節の形）。画面のファイルとの対応は、`screens/views.ts` の `Views` が持つ */
export const Boundaries = {
  home: { name: "ホーム", path: "/" },
  orderDone: { name: "注文の完了", path: "/orders/done" },
  signIn: { name: "サインイン", path: "/sign-in" },
  cart: { name: "カート", path: "/cart" },
  item: { name: "品物", path: "/items/:itemId" }
} as const
