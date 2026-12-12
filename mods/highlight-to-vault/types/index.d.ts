// mocks/highlight-to-vault/index.html から scripts/mock-to-mod.mjs で生成。
// 全場面の状態から推論した型。名前の付いた型に分けるなど手で直してよい（形を変えたら state.ts の shape も上げる）。
export type State = { selection: string | null; draft: null | { title: string; body: string; tags: string[]; files: string[]; date: string; project: string }; recent: ({ title: string; tags: string[]; date: string; project: string })[]; vault: string | null; error: null | string; toast: null | string }

declare module 'claude-code' {
  interface PluginState {
    'highlight-to-vault': { state: Shaped<State>; touched: string[] }
  }
}
