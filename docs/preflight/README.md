# 掲載前の差分と再試験

基準はゲーム 9018d94、実験場 1c9f4cb、公開 main b409ef9、gh-pages 8080276。以下の「前」は12月17日の報告書・一覧とGitの確認結果を含む。全項目を実機で再現したという意味ではない。[手元の変更前](before.txt)と[変更後](after.txt)は同条件の抜き取り。320×568、文字200%、開始手順で複数接触し、その後1本で開始。saved は起点未指定の共通モジュールで false を維持する。受付有効時の成功条件は別の intake 試験で確認する。

[Chromium 左、WebKit 右の比較](side-by-side.jpg)。上からホーム・結果・拡大時の案内。結果は各試行で独立。[掲載画像の小型19対10表示](thumb.jpg)。

## 再試験一覧

G はこの版の src/ と tests/、L は [実験場 #293](https://github.com/chameleonjp-lab/chameleonjp_lab/pull/293)、P は [公開 #48](https://github.com/chameleonjp-lab/chameleonjp-home-pages/pull/48) の release/。ブラウザの検査名は .cjs を省略。npm test と README のループバック環境で node tests/all.cjs。実験場の実ファイルと一時DBを使い、共有サービスには送信しない。各版の合否はPRの最終コミットのChecksを参照。

|番号|再現・変更前|変更ファイルと変更後の判定|検査・残る確認|
|--|--|--|--|
|HS-01|通知153718090558で設定が空。04:33は旧32件|G publish.yml と P head_spinner.py。古いSHA、権限拒否、配信待ちを分離。定期便の後、05:07には旧PRの47件が通常・更新確認の両方で一致|notify.sh、review_spinner.py。新しい通知は設定とマージ待ち|
|HS-02|requireBatch で false|G starts.js、L play-start.js。隔離時に2タブ、同一ID再読込、部分受理、応答消失、古い累計を再送して2件を維持|intake。実DB未接続|
|HS-03|一覧・検索で0件|L lab-catalog.js、games.html、i18n、index.html。取得失敗と重複データでもアクションに1件。日付未定|test-spinner.mjs、test-spinner-browser。掲載待ち|
|HS-04|人数欠落で回数も空欄|L index.html、集計生成と P snapshot.py。未取得、0、3、古い7件を分離。人数欄・順位なし|test-spinner-browser。実集計未確定|
|HS-05|実験場の更新を固定値が拒否|P lab_update.py、publish.py、render.py、catalog.py。承認した8ファイルのみ差し替え。55作品と別配信1作品|test_catalog.py、PR check。将来の集計更新は再承認|
|HS-06|同日中の掲載境界が未定|G starts.js、L play-start.js、counts.sql。起点−1msを控えに残し一致と翌日を受け渡す。日別集計前に判定|recovery、test-spinner.mjs。起点は null、過去分判断待ち|
|HS-07|旧キーと入力欄|G index.html、style.css、menu.js、services.js、i18n.js。旧値を残し、画面・共有・集計に含めない|browser、storage、locales、intake|
|HS-08|起動前の順位表DOMと送信コード|同上。初期DOMにもなし。共有ダイアログと2種類のベストは維持|services.js、browser、round。過去の実送信は推定しない|
|HS-09|仮の順位受付依存|G tests/。旧値を入れて非表示、外部入力形式・翻訳キーを検査|services.js、locales、intake。全訳の母語話者校閲は別|
|HS-10|旧版を同一タブに保持|G starts.js。停止中は保留し再検証。内容別URLで再読込なしに復旧|recovery。実CDNの切替は未実施|
|HS-11|未来時刻の先頭で停止|G starts.js。先頭・途中・末尾拒否を末尾保留。50件単位、全体障害は1回で停止|recovery、104件追加|
|HS-12|保存拒否後の再読込で消失|G starts.js、menu.js。IndexedDBで復元、双方不可なら警告し続行|recovery、storage。双方不可のまま閉じると残せない|
|HS-13|2本指で1開始|G app.js。両解放順で0、単独で1。プレイ中は併用可|preflight、starts、contact、fair、order、realtime、contacts.js。contact.md 01〜10、11〜13はHS-16/01/05|
|HS-14|拡大で下端624/574px|G style.css、app.js。554px。11サイズ×15言語×3文、200%を両エンジンで検査|preflight。実機の切欠きは未確認|
|HS-15|固定画像とメタ情報なし|G assets/head-spinner-share.jpg、index.html、L index.html。提供JPEGと一致、1200×630、166608バイト|thumb.jpg、test-spinner-browser。公開後の実URLは未確認|
|HS-16|必須ブラウザ試験が3本|G verify.yml、all.cjs。既存12本に実結合、障害、復旧、全言語の共有を追加|PR検査。直列で競合を避ける|
|HS-17|PNG失敗でも画像用表示|G card.js、menu.js。null、例外、4秒無応答、遅延後は本文と再作成。取消は閉じる|preflight、trivia。端末の共有先による添付の差は未確認|
|HS-18|同じ言語で雑学取得失敗が継続|G menu.js。初回だけ遮断し6回転を再試行、再取得後は再利用|preflight、trivia、trivia.js。15言語×296件|
|HS-19|320×460でスクロール必要|G style.css。縦移動で下部へ。拡大結果の並びと操作を検査|preflight、trivia。全組合せの実機確認は別|
|HS-20|待機中の戻る操作なし|別案。app.js の開始候補を破棄し全指解放を待ってホームへ。プレイ中には追加しない|未実装。待機・中断・連打で開始0を条件にする|
|HS-21|WebGL非対応時にも再読込のみ|G app.js、index.html。非対応ではその他のゲーム、モデル503では再読込|boot。実GPUの故障は未確認|
|HS-22|click単独では加速しない|現状はポインター操作のみ。別案はキーボードと支援操作の起動を同一入力列に入れ、リピートと合成clickを重複排除|未実装。左右開始と円操作を含めて検証する|
|HS-23|背景2点を配信|loft.webp と studio.svg は実行参照なし。履歴と出典を残し本フォルダへ移動、音源変更なし|git ls-files、P collect。管理外の直リンク利用は不明|
|HS-24|初版と非掲載案が混在|G README と本表で現行仕様を優先。名前・順位は廃止、非掲載パッチは履歴|services.js の否定検査で再導入を検出|

## 手動確認と判断待ち

iPhone 17 Pro Safari 実機は未確認。隔離版でアドレスバー展開・収納、端末回転と復帰、文字拡大、2本指の離す順、10回目の加速保持中の円タップ、消音と割込み復帰、共有シートのPNGとキャンセルを確認する。投稿せず閉じる。プライベートブラウズの保存制限と機内モードからの復帰も隔離受信で行う。

通知用設定の値は参照しない。設定一覧の取得は403で原因は特定できなかった。管理者が対象リポジトリへの割当、環境の範囲、期限、公開側のActions権限を確認する。通知と定期便は独立。公開側の進行中の #46 と #47 を先に照合し、ゲームのマージと全件照合、次に実験場と公開側の順。掲載時刻・DB差分・集計資料の承認までは受付停止を維持。差し戻しは新しい revert PR を検査し、開始IDや累計を削除しない。
