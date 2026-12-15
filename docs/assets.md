# 人物と素材

姿勢と衣装は本作用に制作。実在人物の写真、判定図、動作キャプチャは使っていない。

| 素材 | 出典・版 | 変更・公開条件 |
| --- | --- | --- |
| 頭部・首の形状と肌色 | MakeHuman Team。 [ara3d-data 1.3.0](https://www.npmjs.com/package/ara3d-data/v/1.3.0) の assets/LICENSE.txt、base.pack、targets.pack、skin_young_african_male.jpg。Data Collection AB、Joel Palmius、Jonas Hauquier による2020年9月のCC0指定 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。改変、組込、公開、再配布可。成人男性の形状差分を適用し、頭と首だけを抽出、頂点カラー化、座標変換と量子化。調査した旧版 makehuman-data の素材は同梱・転用していない。 |
| ロゴ・数字・判定 | Anton Regular 2.116、Copyright 2020 The Anton Project Authors (https://github.com/googlefonts/AntonFont.git)。[Fontsource 5.2.6](https://www.npmjs.com/package/@fontsource/anton/v/5.2.6) の Latin WOFF2 | 無改変。[SIL OFL 1.1](../assets/Anton-OFL.txt) の著作権・許諾文と共に公開・再配布可。フォント単体での販売不可。 |
| 身体、手、目、帽子、服、靴、胸の図柄、影、効果音 | 本作用の src/pose.js、model.js、stage.js、light.js、audio.js とCSS | 自作コードと図形、合成音。第三者の追加ライセンス条件なし。作品自体の公開や再許諾は管理者の判断。 |

同梱WOFF2はFontsource 5.2.6の files/anton-latin-400-normal.woff2 とバイト一致（SHA-256 `9b2c42f4fa7d493fc20db0cbf384db4c561f091b1ecff6e5afd25c86d4b4d462`）。同パッケージの LICENSE 冒頭は Google Inc. だが、配布フォントの name ID 0 と [Google Fonts の Anton OFL](https://github.com/google/fonts/blob/main/ofl/anton/OFL.txt) の一致する表記を採用。許諾本文は変更なし。

## スタジオと衣装の更新

背景の `assets/loft.webp` は本作用に OpenAI の画像生成機能で作成した無人のスタジオ。生成した原画を WebP に変換し、同じサーバーから配信する。旧背景の `studio.svg` は過去版の資料として残す。背景の画像を読み込めない場合も、壁と床の色をスタイルシートで表示する。

人物は既存の頭部データと、本作のプログラムが描く立体を組み合わせている。シャツの HS は起動時に描き、布の動きに合わせて変形させる。左窓に合わせて人物を光源側から一度描き、光を遮る部分を 512 × 512 の深さの画像に記録する。これを使って服、肌、床に影を付ける。手や頭が床に近い部分には別途短い影を重ねる。

影の計算では、人物と同じ頂点を間引いて使う。プレイ中に描画の遅れが続いた場合は、そのラウンドの間だけ人物が自分に落とす影を省き、窓の方向から床に直接影を投影する。次の開始姿勢で通常の描画に戻す。

## 再生成

人物の形状は頭部と首のデータを除いて起動中に生成する。骨格の単位はcm。頭頂、肩、肘、手首、骨盤、膝、足首から各断面の位置と向きを求め、関節付近の頂点で前後の骨の影響を補間する。胴は肩と腰の間でひねりを分配。手は床の目標から2本の骨の長さを保って肘を逆算する。面法線を毎回更新し、WebGL 2に転送する。GLBの読み込みや外部CDNは不要。

head.bin は頂点数（uint16）、座標（int16、0.01cm）、三角形の頂点番号（uint16）、頂点RGB（uint8）の順。多バイト整数はリトルエンディアン。再生成にはPython、NumPyとPillowを使用する。リポジトリ直下から以下を実行する。

```sh
mkdir -p .work/ara
npm pack --ignore-scripts --pack-destination .work ara3d-data@1.3.0
tar xzf .work/ara3d-data-1.3.0.tgz -C .work/ara --strip-components=1
python3 tools/face.py
```

head.bin を差し替える場合、生成物を検証後に src/stage.js の FNV-1a 値も更新する。算出例は次の通り。

```sh
node -e "console.log(require('fs').readFileSync('assets/head.bin').reduce((a,b)=>Math.imul(a^b,16777619),2166136261)>>>0)"
```

## PR #4 後の更新

上着とパンツの断面、関節の曲げに追従する折り目、指の開閉、靴の形状と配色、材質ごとの反射と床の影は本作のコードで生成。操作見本と目印も CSS の図形。頭部データ、フォント、スタジオの原画に変更なし。追加の第三者素材や追加ライセンスはない。比較映像の背景と横カメラは検査専用。


## プレイ中の音楽

制作者から本作用に提供された East Side BGM、West Side BGM、Old School Hip-Hop、Block Party BGM の4曲を収録。提供元のWAVには Suno の制作情報が含まれています。曲の長さと構成を保って MP3（48 kHz、ステレオ、160 kbps）に変換しました。素材単体の二次利用に関する許諾は含みません。
