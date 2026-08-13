# Image Research Book

![架空データで構成したImage Research BookのLibrary画面](docs/screenshots/library-overview.svg)

スマホで見つけた参考画像を、**集める → タグで整理する → 必要なものだけ選ぶ → ボードとして共有する**まで、一つの流れで扱うクラウド型Research Bookです。

対象は、デザイナー、企画担当、リサーチ担当です。カメラロール、チャット、メモ、スライドへ散らばりやすい参考画像を、テーマと意思決定の文脈を保ったまま整理する課題を扱います。ファッション・ブランド企画では、ムードボード、競合調査、素材研究、売場やキャンペーンの方向性共有に使えます。

> この公開リポジトリは架空fixtureと自作SVGだけを含む参照実装です。実利用者データ、実画像、既存Cloudflare binding、アカウント識別子、公開済み環境には接続していません。利用者数や成果など、確認できない実績値も記載していません。

## 主要フロー

1. スマホの写真／カメラ／Apple ShortcutからJPEGまたはPNGを追加します。
2. Libraryの中でタイトル・タグを整え、テーマで検索します。
3. 企画に必要な画像だけを複数選択します。
4. 選択画像からボードを作り、一つの方向性として見返します。
5. 招待相手には専用の空Libraryを渡し、他の人の画像を見せません。

![架空データで構成したリサーチボード画面](docs/screenshots/board-share.svg)

## 何を設計したか

- **顧客体験**：画像保存ではなく、収集からボード化までの連続した調査体験。
- **共有と分離**：Libraryごとに画像・タグ・検索・ボード・削除を分離。クライアントが別Library IDを送っても、サーバーが確定したLibraryから動きません。
- **クラウド構成**：R2へ画像本体、D1へ画像情報・タグ・ボード・invite hash・回復記録を保存。
- **移行判断**：既存の`access`／`device`互換を残し、より安全なinvite方式を追加。`invite`、`access`、`device`が同時ならinviteが必ず優先されます。
- **招待の安全性**：256 bit乱数の生tokenは発行時に一度だけ返し、D1にはSHA-256 hashのみ保存。期限・初回利用・最終利用・失効を記録します。
- **URL漏洩の低減**：ブラウザはinviteを12時間のSecure／HttpOnly／SameSite cookieへ交換し、表示URLからtokenを除去します。
- **画像の安全性**：MIME名だけで信頼せず、magic bytes＝ファイル中身、容量、寸法、総画素数、破損、timeoutを検査。EXIF等の位置情報を落としてからR2へ保存します。
- **権限**：招待相手は閲覧・追加・タグ整理・検索・ボード作成まで。invite発行・失効、画像・ボード削除は所有者だけです。
- **失敗回復**：R2／D1の片側失敗を自動テストし、削除途中の不整合は`cleanup_jobs`から対象1件だけ再試行できます。

## 構成

```mermaid
flowchart TB
  Input["Mobile photos / camera / Shortcut"] --> Validate["Image validation + metadata removal"]
  Validate --> Scope["Server resolves one Library"]
  Owner["Owner access + compatible device"] --> Scope
  Invite["Invite hash → short HttpOnly session"] --> Scope
  Scope --> API["Next.js 16 / vinext routes"]
  API --> R2["R2 · private sanitized bytes"]
  API --> D1["D1 · images, tags, boards, invite state"]
  D1 --> Board["Selected research board"]
```

詳しくは[architecture](docs/architecture.md)と[data model](docs/data-model.md)をご覧ください。

## 重要なプロダクト判断

| 判断 | 理由 | 代償 |
|---|---|---|
| inviteごとに空Libraryを作る | 共有相手へ無関係な調査画像を見せない | Library管理が増える |
| `device_id`列を残してLibraryとして扱う | 既存の保存URLとデータを壊さず移行する | 名前に互換性の痕跡が残る |
| R2とD1を分ける | 画像本体と検索・関係データの役割が違う | 片側失敗の回復設計が必要 |
| 招待相手の削除を禁止する | 共同整理の利便性を残し、破壊範囲を絞る | 所有者に削除作業が残る |
| JPEG／PNGに限定する | 中身検査と位置情報除去を確実にする | HEIC等は変換後に追加する必要がある |

判断の背景は[product decisions](docs/product-decisions.md)、共有範囲は[privacy and sharing](docs/privacy-and-sharing.md)にまとめています。

## プライバシー・安全設計

- 生のinvite token、session secret、owner credentialをdatabase、HTML、ログ、エラーへ出しません。
- 存在しないIDと他LibraryのIDは同じ`not found`を返し、ID列挙による存在確認を難しくします。
- R2 object keyはサーバー確定のLibraryとUUIDから作り、利用者のファイル名を使いません。
- 画像配信はprivate、`no-store`、`nosniff`。全レスポンスは`Referrer-Policy: no-referrer`です。
- 第三者script・画像・analyticsを読み込まないCSP＝読み込み先制限を設定しています。
- Apple Shortcutだけはブラウザcookieを使えないため、期限つきinvite URLを使います。制約と運用は[SECURITY.md](SECURITY.md)に明記しています。

## ローカル起動

必要条件：Node.js `>=22.13.0`

```bash
npm ci
cp .env.example .env.local
npm run dev
```

ローカルではMiniflareのD1／R2 mockが動きます。`.env.local`はgit対象外です。owner画面はローカル用の`dev-view`を使って開けます。Cloudflareへdeployする必要はありません。

架空fixtureは`fixtures/library.json`です。テスト用のLibrary、画像情報、タグ、ボードだけを含み、画像本体や実在人物は含みません。

## テスト

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run security:scan
# build後のCloudflare local preview
npm start
# または全て
npm run test:ci
```

自動テストは、legacy／device互換、inviteのhash・期限・利用・失効、URL tokenのsession交換、Library越境、権限、画像形式・破損・容量・寸法・timeout、EXIF除去、R2／D1片側失敗、架空fixtureだけの一連操作を確認します。GitHub Actionsでも型検査を含む同じ検証とgitleaksを実行します。

## 制約とロードマップ

- 現在はJPEG／PNGのみ。HEICは監査可能な変換経路を設計してから追加します。
- 既存互換のowner `access` queryは残しています。新しいclientはAuthorization headerを推奨します。
- Shortcut用inviteはURLに残るため、短い期限・失効・queryを残さないedge log設定が必要です。
- `cleanup_jobs`の再試行は運用者または将来のscheduled workerが行います。
- 次は、デザイナー／企画担当へのタスク調査、board単位の読み取り専用共有、出典・権利メモ、監査済みHEIC変換を検証します。

## Repository guide

- `app/`：画面とserver route
- `lib/request-scope.ts`：Library決定の優先順位
- `lib/image-validation.ts`：画像中身検査とmetadata除去
- `lib/storage-safety.ts`：R2／D1失敗回復
- `lib/local-mock.ts`・`fixtures/`：実Cloudflare不要の架空mock
- `tests/`：分離・invite・upload・回復・fixture E2E
- `wrangler.example.jsonc`：placeholderだけのCloudflare設定例

## License

自作部分は[MIT License](LICENSE)です。直接依存のライセンスは[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)に記載しています。スクリーンショットとfaviconはこのリポジトリ用に作成したSVGです。

## English Summary

Image Research Book is a privacy-aware visual research library for designers, planners, and researchers. It connects mobile collection, tagging, selection, and board sharing while isolating every Library on the server. Image bytes live in R2, relational metadata lives in D1, invite secrets are hashed, browser invite URLs are exchanged for short HttpOnly sessions, and the public repository uses fictional fixtures only.
