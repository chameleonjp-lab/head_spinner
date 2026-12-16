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
