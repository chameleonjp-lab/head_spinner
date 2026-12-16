#!/usr/bin/env bash
# From the project root with Playwright, ImageMagick, FFmpeg and the local server.
set -eu
g=.work/finale
out=docs/finale
mkdir -p .work/base "$out"
git archive 5ff282b9 index.html style.css src assets | tar xf - -C .work/base
node tests/studies.cjs
node tests/finale.cjs chromium proof
node tests/finale.cjs webkit
node tests/locales.cjs webkit
node tests/locales.cjs chromium
montage "$g"/{before,chromium-after}.png -tile 2x -geometry +1+1 "$out/row.jpg"
cp "$g/chromium-red.png" "$out/bad.png"
montage "$g"/arms{1,0}{0,1}{0,1,2,3,4}.png -background '#354050' -tile 5x -geometry 402x480+1+1 "$out/arms.jpg"
montage "$g"/arms{1,0}{0,1}{5,6}.png -background '#354050' -tile 4x -geometry 335x+1+1 "$out/hands.jpg"
montage "$g"/p??.png -tile 5x -geometry 318x+1+1 "$out/cards.jpg"
montage "$g"/ui-webkit-*.png -tile 5x -geometry 320x+2+2 "$out/locales.jpg"
montage "$g"/image-webkit-*.png -tile 3x -geometry 520x+2+2 "$out/images.jpg"
for n in 12 120 250; do
  ffmpeg -y -loglevel error -framerate 24 -i "$g/$n-%d.jpg" -c:v libx264 -pix_fmt yuv420p -movflags faststart -crf 21 "$out/$n.mp4"
done
bash tools/compare-calls.sh
node tools/listen.mjs | ffmpeg -y -loglevel error -f f32le -ar 24000 -ac 1 -i - -b:a 96k "$out/cues.mp3"
