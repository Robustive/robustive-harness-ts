/** フロントの choreography が受ける、画面の側の道具 */
export type FrontendChoreographyContext = {
  readonly notify: (message: string) => void
}
