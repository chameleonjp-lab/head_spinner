# ヘッドスピナー

「遊ぶ」で待機。ダンサーの周りを左右に払うと回り始めます。傾いた側と反対の円をタップし、余裕があるときに下の「加速」を押します。体勢が崩れた瞬間までの整数回転が記録になります。

[要件](docs/requirements.md) ・ [プレイ動画](docs/review/current.mp4) ・ [修正前の画面（PR #4）](docs/review/ddce116.jpg) ・ [検査と制約](docs/review/safari.md) ・ [素材](docs/assets.md)

![ホーム、待機、傾き、外して押し直せる状態、結果](docs/review/current.jpg)

## 起動

静的なHTTPサーバーから `index.html`、`style.css`、`src/`、`assets/` を同じ階層で配信します。ビルド不要、WebGL 2 が必要です。開発用の例はリポジトリ直下で `python3 -m http.server 3000 --bind 127.0.0.1`、同じPCで `http://127.0.0.1:3000/` を開きます。

## 公開

[ヘッドスピナーを開く](https://chameleonjp.com/head_spinner/)

公開先とXの共有先をこのアドレスに統一しています。実験場の集計やランキングは未接続です。

`main` の更新時に「Verify Head Spinner」がテストします。合格した版を[新ドメインの配信処理](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions)が定期的に確認し、自動で反映します。配信したコミットは [release.json](https://chameleonjp.com/head_spinner/release.json) で確認できます。このリポジトリ単独では Pages にデプロイしません。

## 開発検査

Node.js 22以上で `npm test`。期待値ファイルを読むのは検査側だけです。別途PlaywrightとそのChromium・WebKitを使う場合は上記サーバーを起動して以下を実行します。検査環境のPlaywrightは1.64.1。WKは標準の起動ファイルを置き換える必要がある環境でのみ指定します。

```sh
npm install --no-save --package-lock=false playwright@1.64.1
npx playwright install chromium webkit
npm run verify

# 画面資料を作る場合のみ
node tests/motion.cjs
node tests/film.cjs
ffmpeg -framerate 30 -i .work/clip/%d.jpg -pix_fmt yuv420p -c:v libx264 -crf 20 -movflags +faststart .work/play.mp4
```

npm test は数値の検査のみです。npm run verify はそれに加えて Chromium と WebKit の両方でブラウザ検査を行います。通信は模擬のみ。realtime.cjs は実時間、接触順などの検査は模擬時計を使います。モデル取得の503と再読込も検査するため、その1回のエラー表示は想定内です。画面資料は `.work/` に生成されます。
