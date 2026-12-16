# 接触判定の検証契約

2026-12-16 23:20 JST。ゲーム main 952955cf88918d097e8c60c8226bc4ad91c5453f、公開 main b409ef99d22da510f3cc3535d6d9fd161d02a50d、gh-pages fe42a3f3de8e0dce1fc229f1bb13deb370d185fd。ゲームの未決PRなし、サイト #44 は gh-pages 向け。公開側は生成方式。新ドメイン5 URLはこの環境から403。下記はGitの値。資料の old は当時の記録との一致のみ。端末キャッシュ、iPhoneの原因は不明。

元の経路は document.pointerdown → DOM対象と fingers → inputFloor → contact → Round.advance → preview → paint・sound → 着地後 result/finished。描画用の仮の転倒と確定の転倒を区別する。README の20秒ルールを優先。前回 #10 は独立した指を導入済み。資料 compare のボタン内10連打保持は169ef7cだけ転倒し、下側境界は3版とも失敗。verify.py は合否に使わない。

|番号|修正前の条件・原因|固定する対照・期待|
|---|---|---|
|01|上端−17（小画面−10）で舞台が指を占有|両順Great、帯0加速、内側1加速、普通の舞台はBad|
|02|1360msで加速後の速度を参照|中心282点→次予定→加速。3500/3680成功、3750失敗|
|03|共通下限と進行済み時刻|1350と+1/20の逆順も等価。旧プレイ不可|
|04|D以後が即確定|D−1のみ救済、受信はD+450未満|
|05|高速10連打、初表示+430で残り約60ms|初表示+150成功、完全に未表示なら中断|
|06|当初の半分を減算|15/40/49/50/51/75%、65ms後は15%のみ成功|
|07|外側の輪が紛らわしい|24含むGreat、40含むNice、外は失敗|
|08|外した指の占有が見えない|解放・取消後のみ再試行。捕捉喪失だけでは不可|
|09|現在の対象と過去の距離を混用|高さ差0/60/120/174で接触時の配置|
|10|Bad表示を共用|待機・解放・再入力・転倒・時間切れを区別、音と保存は一度|
|11|verify.ymlにブラウザなし|PR/mainで失敗時停止|
|12|49727683860で通知設定不足|検査済み最新pushのみ。通知後の公開確認と定期確認を分離|
|13|49773412374でサイト全体の固定件数不一致|他作品を固定しゲーム配下は検査SHAの全パスと内容を照合|

## Git の SHA-256

169ef7c2bd96b404cee21b2fee4f5bbb57ed8198
dc98d21970bd75b6eb0d237dfdac50783dc4375deba63872b59931bb994fbed5  index.html
e963681ba9e2bfb029d2030011b49356afcebdc3696a363bd7680eff92cdff58  style.css
08531b3bb8d51283f933433fdb7b7e8f012034886e6e6fa8a1838fd02ee42b1b  src/app.js
9e3d48dbb21406c8d114e67eaed78de910338191214e9fe3c2c3e152f9ab1709  src/game.js

5ff282b9949e8ed232541bd23ec6d88725483ff0
1014803a0ebd8f324954f0a5ad29d9b4a97def0f67cef5f366fefe750e274896  index.html
0f0be1d63c2324f0e39c95e9cf2ea326e9bbc7f1800df77c96878eb0b6d3c087  style.css
473a96334818776f6deeeee6a63d0e8918d6375a4488fdd7247a2786e31d277d  src/app.js
3f8b10b6c8c779fd32ee7382df26472111b92ac87adb2b62253581d54456490c  src/game.js

952955cf88918d097e8c60c8226bc4ad91c5453f
884494441288610432efd3a3a208f3d9be10a07f6e0dfbde313eb5187d8011d3  index.html
fac89a45bc5ab9f34da848f35ab9cfa6531b2b154884e3018a292fa049f1d0be  style.css
880326ace74041f7e3013bc1de8ae09672f38244490450407c25fbd41e75356d  src/app.js
3f8b10b6c8c779fd32ee7382df26472111b92ac87adb2b62253581d54456490c  src/game.js

## 再検査

2026-12-16 23:36:15 JST に[公開側の読み取り検査](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/runs/49821466020/job/153504710675)で新ドメインを直接取得できた。release.json は SHA-256 f5f961c6d265d7c556a936f50e7423f460e9450de8f907745d2c2d83ced4238f で commit は上表の5ff282b。4ファイルとも上表の同版と一致。誰かの端末が読んだ版を示すものではない。

PR初版では320×568でスワイプ案内を隠す前に加速位置を記録してしまい、途中描画なしで100msごと10回加速すると0回、続く中心はGreatだった。描画のレイアウトが確定した時点で両領域を保存し、tests/fair.cjs ではGreatだけでなく音と指の保持も検査する。50%ちょうどの即転倒は浮動小数点の丸めを1兆分の1秒まで吸収。通常の期限そのものは延長しない。

入力時刻は開始・再開時に下限を設定し、同じ円で異なる系列の接触順が逆転した場合だけ採点を再計算。前の表示確定区間や採用済み時刻から450msを超えて逆行する入力は戻さない。同一の操作系列内の順序逆転は復元しない。confirmLate の旧期待値は D+390 でBad、D+740で終了音。今回から D+390 はまだ判定中、D+740 はBadのみ、D+800 で終了音。D+450は受信対象外。

README のループバックサーバーを起動し、npm test、npm run verify、bash tests/notify.sh を実行。別途 node tests/proof.cjs chromium と node tests/proof.cjs webkit で下記を再生成できる。通信はループバックのみ。テストだけでログを注入。時刻は stamp・received・start・shown がms、deadline・at・next は開始からの秒。preview は仮の集計、confirmed は採用済みの入力。実時間は402×874の中心と加速中央または上端−17を両順で試す。ChromiumはCDPのタッチ2点、WebKitはマウス保持とタッチ。Chromiumで当初マウスで開始した試験は円が出ず失敗したため、開始もブラウザタッチに統一。Safari実機は未確認。

|状態|Chromium|WebKit|
|---|---|---|
|normal|![Chromium normal](contact-proof/chromium-normal.png)|![WebKit normal](contact-proof/webkit-normal.png)|
|held|![Chromium held](contact-proof/chromium-held.png)|![WebKit held](contact-proof/webkit-held.png)|
|retry|![Chromium retry](contact-proof/chromium-retry.png)|![WebKit retry](contact-proof/webkit-retry.png)|
|pending|![Chromium pending](contact-proof/chromium-pending.png)|![WebKit pending](contact-proof/webkit-pending.png)|
|fall|![Chromium fall](contact-proof/chromium-fall.png)|![WebKit fall](contact-proof/webkit-fall.png)|

[時系列ログ](contact-proof/) の fixed は時刻固定、real は3D実時間。

### iPhone 17 Pro での確認手順

1. SafariのWebインスペクタで新ドメインの release.json と実際の応答4本を照合。OS・Safari・縦画面の表示バーと拡大率を記録する。
2. 横にスワイプして、加速中央を10回連打し最後だけ保持。別の指で円の中心を押す。左右上下でGreatが各1回、余分なBadがなく、長押し中は加速が増えないかを見る。
3. 加速直上の余白でも両順で試し、加速せずGreatになることを確認。次は舞台で外し、外した指を離すまで3本目で成功しないこと、離して期限内なら再入力できることを確認。期限後の新規接触では転倒する。
4. 表示バー開閉、回転して縦に戻す、非表示・再開でも繰り返す。共有やランキング送信は行わない。

一時コピーで個別に (01) 舞台下端までタップを許可、(02) 同時刻の並べ替えを削除、(04) 期限後に即 advance(limit) を戻した。各コピーで Chromium の fair がそれぞれ下端のBad、3.680秒の不一致、期限後の加速先行でBadを検出。失敗ログを contact-proof/mutation-*.log に保存。変更を戻したソースは提出に含めていない。

直接通知は [49727683860](https://github.com/chameleonjp-lab/head_spinner/actions/runs/49727683860) で設定不足。後続の main push 通知成功なし。設定メタデータ取得は403。管理者は対象リポジトリ限定の既存設定の有無・期限・権限を確認する。定期確認は公開側 main に残る。通知済み、マニフェスト確認済み、公開物全件の照合済みは別の状態。
