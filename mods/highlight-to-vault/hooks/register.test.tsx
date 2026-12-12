// mocks/highlight-to-vault/index.html から scripts/mock-to-mod.mjs で生成。
// 全場面 × サーフェス × 描画サイトで、ツリーがサーフェスに拒否されずに描けることを確かめる。
// 見た目はモックで確認済みの前提。ここで落ちたら、そのサイト・サーフェスで描けない要素や props がある。
import { expect, test } from 'claude-code/testing'

const PLUGIN = 'highlight-to-vault'
const SCENARIOS: Record<string, unknown> = {
  "選択中（右クリック）": {
    "selection": "$.session.load による巻き戻しはターミナル版だけで使える。アプリ版で分岐を切り替える Mod は作れない。",
    "draft": null,
    "recent": [
      {
        "title": "10秒の上限に $ 呼び出しの時間は含まれない",
        "tags": [
          "mod"
        ],
        "date": "12-11",
        "project": "claude-mods"
      },
      {
        "title": "ターミナル版の Svg は空の Box になる",
        "tags": [
          "mod",
          "ハマりどころ"
        ],
        "date": "12-09",
        "project": "claude-mods"
      },
      {
        "title": "WAL モードはネットワークドライブで使わない",
        "tags": [
          "sqlite"
        ],
        "date": "12-05",
        "project": "inventory-api"
      }
    ],
    "vault": "D:/Obsidian/Knowledge",
    "error": null,
    "toast": null
  },
  "整えて保存": {
    "selection": null,
    "draft": {
      "title": "巻き戻しはターミナル版だけ",
      "body": "$.session.load による巻き戻しはターミナル版だけで使える。アプリ版で分岐を切り替える Mod は作れない。",
      "tags": [
        "mod",
        "設計判断"
      ],
      "files": [
        "docs/rich-display.md"
      ],
      "date": "2026-12-12",
      "project": "claude-mods"
    },
    "recent": [
      {
        "title": "10秒の上限に $ 呼び出しの時間は含まれない",
        "tags": [
          "mod"
        ],
        "date": "12-11",
        "project": "claude-mods"
      },
      {
        "title": "ターミナル版の Svg は空の Box になる",
        "tags": [
          "mod",
          "ハマりどころ"
        ],
        "date": "12-09",
        "project": "claude-mods"
      },
      {
        "title": "WAL モードはネットワークドライブで使わない",
        "tags": [
          "sqlite"
        ],
        "date": "12-05",
        "project": "inventory-api"
      }
    ],
    "vault": "D:/Obsidian/Knowledge",
    "error": null,
    "toast": null
  },
  "保存した一覧": {
    "selection": null,
    "draft": null,
    "recent": [
      {
        "title": "10秒の上限に $ 呼び出しの時間は含まれない",
        "tags": [
          "mod"
        ],
        "date": "12-11",
        "project": "claude-mods"
      },
      {
        "title": "ターミナル版の Svg は空の Box になる",
        "tags": [
          "mod",
          "ハマりどころ"
        ],
        "date": "12-09",
        "project": "claude-mods"
      },
      {
        "title": "WAL モードはネットワークドライブで使わない",
        "tags": [
          "sqlite"
        ],
        "date": "12-05",
        "project": "inventory-api"
      }
    ],
    "vault": "D:/Obsidian/Knowledge",
    "error": null,
    "toast": null
  },
  "保存に失敗": {
    "selection": null,
    "draft": {
      "title": "巻き戻しはターミナル版だけ",
      "body": "$.session.load による巻き戻しはターミナル版だけで使える。アプリ版で分岐を切り替える Mod は作れない。",
      "tags": [
        "mod",
        "設計判断"
      ],
      "files": [
        "docs/rich-display.md"
      ],
      "date": "2026-12-12",
      "project": "claude-mods"
    },
    "recent": [
      {
        "title": "10秒の上限に $ 呼び出しの時間は含まれない",
        "tags": [
          "mod"
        ],
        "date": "12-11",
        "project": "claude-mods"
      },
      {
        "title": "ターミナル版の Svg は空の Box になる",
        "tags": [
          "mod",
          "ハマりどころ"
        ],
        "date": "12-09",
        "project": "claude-mods"
      },
      {
        "title": "WAL モードはネットワークドライブで使わない",
        "tags": [
          "sqlite"
        ],
        "date": "12-05",
        "project": "inventory-api"
      }
    ],
    "vault": "D:/Obsidian/Knowledge",
    "error": "D:/Obsidian/Knowledge に書き込めません（書き込みが許可されていません）",
    "toast": null
  },
  "Vault 未設定": {
    "selection": null,
    "draft": null,
    "recent": [],
    "vault": null,
    "error": null,
    "toast": null
  },
  "空": {
    "selection": null,
    "draft": null,
    "recent": [],
    "vault": "D:/Obsidian/Knowledge",
    "error": null,
    "toast": null
  }
}
const SITES = [
  {
    "id": "ContextMenu/desktop",
    "component": "ContextMenu",
    "surface": "desktop",
    "props": {}
  },
  {
    "id": "Pane/desktop",
    "component": "Pane",
    "surface": "desktop",
    "requestId": "highlight-to-vault",
    "props": {
      "title": "Vault",
      "isFocused": false,
      "bodyColumns": 40,
      "placement": "dock",
      "scroll": {
        "offset": 0,
        "bodyRows": 20
      },
      "view": {}
    }
  },
  {
    "id": "Pane/terminal",
    "component": "Pane",
    "surface": "terminal",
    "requestId": "highlight-to-vault",
    "props": {
      "title": "Vault",
      "isFocused": false,
      "bodyColumns": 40,
      "placement": "dock",
      "scroll": {
        "offset": 0,
        "bodyRows": 20
      },
      "view": {}
    }
  },
  {
    "id": "Pane/desktop/widget",
    "component": "Pane",
    "surface": "desktop",
    "requestId": "highlight-to-vault",
    "props": {
      "title": "Vault",
      "isFocused": false,
      "bodyColumns": 40,
      "placement": "widget",
      "scroll": {
        "offset": 0,
        "bodyRows": 20
      },
      "view": {}
    }
  }
]
// 場面ごとに、モックのフックが next(e) をそのまま返す（何も描かない）サイト
const PASS_THROUGH: Record<string, string[]> = {
  "選択中（右クリック）": [],
  "整えて保存": [
    "ContextMenu/desktop"
  ],
  "保存した一覧": [
    "ContextMenu/desktop"
  ],
  "保存に失敗": [
    "ContextMenu/desktop"
  ],
  "Vault 未設定": [
    "ContextMenu/desktop"
  ],
  "空": [
    "ContextMenu/desktop"
  ]
}

const drewBy = (node: any, plugin: string): boolean =>
  !!node && typeof node === 'object' &&
  (node.part?.plugin === plugin || (Array.isArray(node.children) && node.children.some((c: any) => drewBy(c, plugin))))

for (const [name, value] of Object.entries(SCENARIOS)) {
  test(`場面「${name}」が全サイトで描ける`, async ($, on) => {
    // 場面の状態を、保存されている値として渡す
    on('state.get', () => ({ value: { value: { shape: 'state-1', value }, version: 1 } }))
    // next(e) の下にいるエンジンの代わり
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })

    for (const { id, ...site } of SITES) {
      const ui = await $.ui.mount({ plugin: PLUGIN, ...site } as any)
      // サーフェスが描けないツリーなら drawn() が拒否する。
      // フックが失敗して飛ばされたら、この Mod が描いた部分（part.plugin）がツリーに残らない
      const tree: any = await ui.drawn()
      const drew = drewBy(tree, PLUGIN) ? '描いた' : '描かない'
      const want = PASS_THROUGH[name]?.includes(id) ? '描かない' : '描いた'
      expect(`${id}: ${drew}`).toBe(`${id}: ${want}`)
      await ui.unmount()
    }
  })
}
