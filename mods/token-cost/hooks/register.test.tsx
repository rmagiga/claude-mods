// mocks/token-cost/index.html から scripts/mock-to-mod.mjs で生成。
// 全場面 × サーフェス × 描画サイトで、ツリーがサーフェスに拒否されずに描けることを確かめる。
// 見た目はモックで確認済みの前提。ここで落ちたら、そのサイト・サーフェスで描けない要素や props がある。
import { expect, test } from 'claude-code/testing'

const PLUGIN = 'token-cost'
const SCENARIOS: Record<string, unknown> = {
  "通常": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 58,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 14,
      "turnDelta": 2.4,
      "history": [
        0,
        7,
        15,
        22,
        34,
        41,
        52,
        58
      ]
    },
    "week": {
      "pct": 48,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        6,
        9,
        3,
        11,
        0,
        9,
        10
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 11,
      "hitAt": null,
      "hitAtShort": null,
      "history": [
        0,
        10,
        22,
        31,
        42,
        48
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 212,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "ペースが速い": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 74,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 28,
      "turnDelta": 6.8,
      "history": [
        0,
        9,
        19,
        30,
        41,
        53,
        66,
        74
      ]
    },
    "week": {
      "pct": 48,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        6,
        9,
        3,
        11,
        0,
        9,
        10
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 11,
      "hitAt": null,
      "hitAtShort": null,
      "history": [
        0,
        10,
        22,
        31,
        42,
        48
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 212,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "上限間近": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 92,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 30,
      "turnDelta": 7.5,
      "history": [
        0,
        12,
        25,
        38,
        52,
        66,
        80,
        92
      ]
    },
    "week": {
      "pct": 78,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        9,
        14,
        6,
        15,
        2,
        14,
        18
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 19,
      "hitAt": "12/11(木) 18時",
      "hitAtShort": "木18時",
      "history": [
        0,
        15,
        33,
        49,
        66,
        78
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 212,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "7日枠のペースが速い": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 58,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 14,
      "turnDelta": 2.4,
      "history": [
        0,
        7,
        15,
        22,
        34,
        41,
        52,
        58
      ]
    },
    "week": {
      "pct": 62,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        8,
        12,
        5,
        14,
        1,
        13,
        15
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 15,
      "hitAt": "12/12(金) 14時",
      "hitAtShort": "金14時",
      "history": [
        0,
        12,
        27,
        40,
        53,
        62
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 212,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "キャッシュ切れ間近": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 58,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 14,
      "turnDelta": 2.4,
      "history": [
        0,
        7,
        15,
        22,
        34,
        41,
        52,
        58
      ]
    },
    "week": {
      "pct": 48,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        6,
        9,
        3,
        11,
        0,
        9,
        10
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 11,
      "hitAt": null,
      "hitAtShort": null,
      "history": [
        0,
        10,
        22,
        31,
        42,
        48
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 25,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "キャッシュ切れ": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 58,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 14,
      "turnDelta": 2.4,
      "history": [
        0,
        7,
        15,
        22,
        34,
        41,
        52,
        58
      ]
    },
    "week": {
      "pct": 48,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        6,
        9,
        3,
        11,
        0,
        9,
        10
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 11,
      "hitAt": null,
      "hitAtShort": null,
      "history": [
        0,
        10,
        22,
        31,
        42,
        48
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": false,
      "leftSec": 0,
      "ttl": "5m",
      "hit": 0,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "ttl_expired_5m"
      ],
      "misses": [
        {
          "at": "13:12",
          "cause": "ttl_expired_5m",
          "tokens": 84200
        },
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 82400,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "まもなく要約": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": {
      "pct": 58,
      "start": "10:00",
      "resetAt": "15:00",
      "resetsIn": 108,
      "rate": 14,
      "turnDelta": 2.4,
      "history": [
        0,
        7,
        15,
        22,
        34,
        41,
        52,
        58
      ]
    },
    "week": {
      "pct": 48,
      "resetAt": "12/13(土) 9:00",
      "resetsInText": "2日20時間",
      "daysLeft": 2.8,
      "daily": [
        6,
        9,
        3,
        11,
        0,
        9,
        10
      ],
      "days": [
        "木",
        "金",
        "土",
        "日",
        "月",
        "火",
        "水"
      ],
      "rate": 11,
      "hitAt": null,
      "hitAtShort": null,
      "history": [
        0,
        10,
        22,
        31,
        42,
        48
      ],
      "axis": [
        "土",
        "日",
        "月",
        "火",
        "水",
        "木",
        "金",
        "土"
      ]
    },
    "cache": {
      "warm": true,
      "leftSec": 212,
      "ttl": "5m",
      "hit": 0.86,
      "recache": 84200,
      "read": 1240000,
      "write": 182000,
      "uncached": 30200,
      "miss": [
        "tools_changed"
      ],
      "misses": [
        {
          "at": "12:34",
          "cause": "tools_changed",
          "tokens": 61000
        },
        {
          "at": "11:05",
          "cause": "ttl_expired_5m",
          "tokens": 48000
        }
      ]
    },
    "context": {
      "tokens": 818000,
      "window": 1000000,
      "compactAt": 835000,
      "compactions": [
        {
          "at": "11:42",
          "before": 171000,
          "after": 38000
        }
      ],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [
      {
        "at": "12:21",
        "text": "ログイン画面のテストを追加",
        "delta": 4.1,
        "input": 3100,
        "output": 9800,
        "cacheRead": 61000,
        "hit": 0.9
      },
      {
        "at": "12:34",
        "text": "CI の失敗を調べて",
        "delta": 6.8,
        "input": 18400,
        "output": 7200,
        "cacheRead": 22000,
        "hit": 0.42
      },
      {
        "at": "12:48",
        "text": "型エラーを直す",
        "delta": 1.9,
        "input": 1200,
        "output": 3400,
        "cacheRead": 70000,
        "hit": 0.93
      },
      {
        "at": "12:59",
        "text": "README を更新",
        "delta": 1.2,
        "input": 900,
        "output": 2100,
        "cacheRead": 74000,
        "hit": 0.94
      },
      {
        "at": "13:10",
        "text": "リファクタリングの計画",
        "delta": 2.4,
        "input": 2600,
        "output": 5100,
        "cacheRead": 79000,
        "hit": 0.86
      }
    ],
    "agents": [
      {
        "name": "Explore",
        "desc": "API の使い方を調査",
        "tokens": 41200,
        "window": 200000,
        "samples": [
          2,
          6,
          11,
          17,
          22,
          26,
          30,
          33,
          35,
          37,
          38,
          39,
          40,
          40,
          41,
          41
        ],
        "running": false
      },
      {
        "name": "general-purpose",
        "desc": "テストを並列で修正",
        "tokens": 18700,
        "window": 200000,
        "samples": [
          0,
          1,
          2,
          4,
          5,
          7,
          8,
          9,
          11,
          12,
          13,
          15,
          16,
          17,
          18,
          19
        ],
        "running": true
      }
    ],
    "cost": {
      "session": 4.82,
      "today": 12.4,
      "week": 61.3,
      "month": 214.7
    }
  },
  "データなし": {
    "now": "13:12",
    "tab": "limits",
    "plan": 100,
    "five": null,
    "week": null,
    "cache": null,
    "context": {
      "tokens": null,
      "window": 200000,
      "compactAt": 167000,
      "compactions": [],
      "parts": [
        {
          "label": "システム",
          "value": 6200
        },
        {
          "label": "ツール",
          "value": 14800
        },
        {
          "label": "MCP",
          "value": 9100
        },
        {
          "label": "メモリ",
          "value": 3300
        },
        {
          "label": "メッセージ",
          "value": 49000
        }
      ]
    },
    "turns": [],
    "agents": [],
    "cost": {
      "session": 0,
      "today": 0,
      "week": 0,
      "month": 0
    }
  }
}
const SITES = [
  {
    "id": "AbovePrompt/desktop",
    "component": "AbovePrompt",
    "surface": "desktop",
    "props": {
      "hasSurvey": false,
      "isCollapsed": false,
      "isWorking": false,
      "maxRows": 1,
      "bodyColumns": 80,
      "scroll": {
        "offset": 0,
        "bodyRows": 1
      },
      "view": {}
    }
  },
  {
    "id": "AbovePrompt/terminal",
    "component": "AbovePrompt",
    "surface": "terminal",
    "props": {
      "hasSurvey": false,
      "isCollapsed": false,
      "isWorking": false,
      "maxRows": 1,
      "bodyColumns": 80,
      "scroll": {
        "offset": 0,
        "bodyRows": 1
      },
      "view": {}
    }
  },
  {
    "id": "Pane/desktop",
    "component": "Pane",
    "surface": "desktop",
    "requestId": "token-cost",
    "props": {
      "title": "使用状況",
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
    "requestId": "token-cost",
    "props": {
      "title": "使用状況",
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
    "requestId": "token-cost",
    "props": {
      "title": "使用状況",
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
  "通常": [],
  "ペースが速い": [],
  "上限間近": [],
  "7日枠のペースが速い": [],
  "キャッシュ切れ間近": [],
  "キャッシュ切れ": [],
  "まもなく要約": [],
  "データなし": [
    "AbovePrompt/desktop",
    "AbovePrompt/terminal"
  ]
}

const drewBy = (node: any, plugin: string): boolean =>
  !!node && typeof node === 'object' &&
  (node.part?.plugin === plugin || (Array.isArray(node.children) && node.children.some((c: any) => drewBy(c, plugin))))

for (const [name, value] of Object.entries(SCENARIOS)) {
  test(`場面「${name}」が全サイトで描ける`, async ($, on) => {
    // 場面の状態を、保存されている値として渡す
    on('state.get', () => ({ value: { value: { shape: 'state-2', value }, version: 1 } }))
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
