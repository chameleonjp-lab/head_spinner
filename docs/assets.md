# 人物と素材

姿勢と衣装は本作用に制作。実在人物の写真、判定図、動作キャプチャは使っていない。

| 素材 | 出典・版 | 変更・公開条件 |
| --- | --- | --- |
| 頭部・首の形状と肌色 | MakeHuman Team。 [ara3d-data 1.3.0](https://www.npmjs.com/package/ara3d-data/v/1.3.0) の assets/LICENSE.txt、base.pack、targets.pack、skin_young_african_male.jpg。Data Collection AB、Joel Palmius、Jonas Hauquier による2020年9月のCC0指定 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。改変、組込、公開、再配布可。成人男性の形状差分を適用し、頭と首だけを抽出、頂点カラー化、座標変換と量子化。調査した旧版 makehuman-data の素材は同梱・転用していない。 |
| ロゴ・数字・判定 | Anton Regular、Google Inc.。[Fontsource 5.2.6](https://www.npmjs.com/package/@fontsource/anton/v/5.2.6) の Latin WOFF2 | 無改変。[SIL OFL 1.1](../assets/Anton-OFL.txt) の著作権・許諾文と共に公開・再配布可。フォント単体での販売不可。 |
| 身体、手、目、帽子、服、靴、舞台、影、効果音 | 本作用の src/pose.js、model.js、stage.js、audio.js、assets/studio.svg とCSS | 自作コードと図形、合成音。第三者の追加ライセンス条件なし。作品自体の公開や再許諾は管理者の判断。 |

## 再生成

顔以外は起動中に生成する。骨格の単位はcm。頭頂、肩、肘、手首、骨盤、膝、足首から各断面の位置と向きを求め、関節付近の頂点で前後の骨の影響を補間する。胴は肩と腰の間でひねりを分配。手は床の目標から2本の骨の長さを保って肘を逆算する。面法線を毎回更新し、WebGL 2に転送する。GLBの読み込みや外部CDNは不要。

head.bin は頂点数（uint16）、座標（int16、0.01cm）、三角形の頂点番号（uint16）、頂点RGB（uint8）の順。多バイト整数はリトルエンディアン。再生成にはPython、NumPyとPillowを使用する。リポジトリ直下から以下を実行する。

```sh
mkdir -p .work/ara
npm pack --ignore-scripts --pack-destination .work ara3d-data@1.3.0
tar xzf .work/ara3d-data-1.3.0.tgz -C .work/ara --strip-components=1
python3 tools/face.py
```
