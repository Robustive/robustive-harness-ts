// Lets TypeScript import `.vue` files (for type-checking)
declare module "*.vue" {
  const component: { readonly name?: string }
  export default component
}
