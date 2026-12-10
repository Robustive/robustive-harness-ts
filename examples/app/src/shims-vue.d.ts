// `.vue` のファイルを、TypeScript から読み込むための宣言（型の検査のため）
declare module "*.vue" {
  const component: { readonly name?: string }
  export default component
}
