# Check Sheet & Knowledge

(2026-12-28に「SN Check & Knowledge」から表示名を変更。リポジトリ名・公開URLは sn-check-knowledge のまま)

本業のServiceNow開発で使う道具です(PC・iPhone両対応、永久無料)。

- **チェックシート**: トップ(製品・仕様)→ ServiceNow → 実装チェックシート → 案件一覧 → 案件ごとのシート。工程(進め方・進捗/要件定義/設計/実装/テスト/リリース)の確認項目をチェックする。種類は `data/checksheets.json` で増やせる
- **ナレッジ**: 一般化したServiceNowの知識・参考コードを検索する(`knowledge.html`)。上部の「ナレッジ ↗」はマネージャーアプリ(progress-tracker-dashboard)のナレッジ一覧を新しいタブで開き、そこに載せたリンク「ServiceNow ナレッジ」からこの画面に来る(2026-12-28、ナレッジを1か所で見るため)
- **⚠ 注意**: キーワードのボタンで、実装時の注意(チェック項目とナレッジ)をまとめて見る

## 今の状態

仮版②(保存版、2026-12-20)。案件の作成・チェックの保存(保存履歴つき)・画面からのナレッジ追加・チェック項目からの関連ナレッジの呼び出しに対応。
保存はGAS(`gas/Code.gs`)経由でGitHubのJSONを書き換える。チェックシートはGAS経由で最新を読む(GitHub Pagesは反映に数分かかるため)。

## 保存を使えるようにする手順(初回のみ、利用者が行う)

1. GitHubの鍵を作る: Fine-grained personal access token。対象リポジトリは sn-check-knowledge だけ、権限は Contents の Read and write。
2. https://script.google.com で新しいプロジェクトを作り、`gas/Code.gs` の中身を貼り付けて保存する。
3. プロジェクトの設定 → スクリプト プロパティに `GITHUB_TOKEN`(1の鍵)と `PASSPHRASE`(合言葉)を登録する。**この2つはリポジトリに書かない。**
4. デプロイ → 新しいデプロイ → 種類「ウェブアプリ」、実行ユーザー「自分」、アクセスできるユーザー「全員」でデプロイし、表示されたURLを `js/config.js` の `gasUrl` に設定する(URLは秘密ではない)。
5. 各端末(PC・iPhone)のアプリの ⚙設定 で合言葉を入力する(そのブラウザだけに保存される)。

`gas/Code.gs` を変えたときは、デプロイを管理 → 編集 → 新バージョン で再デプロイする。

## データ

| ファイル | 中身 |
|---|---|
| `data/checksheets.json` | チェックシートの一覧(製品 → 種類の2段) |
| `data/template.json` | チェック項目の雛形(新しい案件を作るときに写す、21項目)と、注意ページのキーワード一覧(8つ) |
| `data/knowledge.json` | ナレッジ(一般化した知識だけ。お客様名・案件固有の情報・鍵は入れない) |
| `data/cases/index.json` | 案件の一覧 |
| `data/cases/<案件ID>.json` | 案件ごとのチェック状態と保存履歴(保存版で作られる) |

## 確認テスト

```
node tests/smoke.js      # 見るだけの動き(PC幅・iPhone幅で4画面)
node tests/save.js       # 保存の動き(GASは偽の応答に差し替え)
node tests/gas-logic.js  # GASのロジック(偽のGitHubで実行。日本語・競合・合言葉など)
```
本物のGASでの確認(書き換え・日本語が化けない・合言葉違いで拒否・保存履歴が増える)は、デプロイ後に手動で行う。

## 管理

要件・設計・経緯は progress-tracker-dashboard の `data/requirements.json`(REQ-SNK-001)と `data/tasks.json`(PTD-160・PTD-174)で管理している。
