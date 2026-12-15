#!/usr/bin/env bash
# Run node tests/gallery.cjs chromium film first.
set -eu
g=.work/gallery
out=docs/arena
mkdir -p "$out" assets/voice
ffmpeg -loglevel error -y -framerate 30 -i "$g/frame%d.png" -pix_fmt yuv420p -c:v libx264 -crf 18 -movflags +faststart "$out/sparks.mp4"
ffmpeg -loglevel error -y -framerate 30 -i "$g/edge%d.png" -pix_fmt yuv420p -c:v libx264 -crf 18 -movflags +faststart "$out/transitions.mp4"
# Original local Flite synthesis. Trim initial pauses, shape articulation
# and dynamics, then master the three calls together with the game frames.
ffmpeg -loglevel error -y \
  -loop 1 -t 1 -i "$g/great.png" -loop 1 -t 1 -i "$g/NICE.png" -loop 1 -t 1 -i "$g/bad.png" \
  -f lavfi -i 'flite=text=Great!:voice=slt' -f lavfi -i 'flite=text=Nice!:voice=slt' -f lavfi -i 'flite=text=Bad!:voice=rms' \
  -filter_complex '
   [0:v][1:v][2:v]concat=n=3:v=1:a=0,format=yuv420p[v];
   [3:a]atrim=start=0.19,asetpts=PTS-STARTPTS,asetrate=16900,aresample=44100,atempo=0.94,aecho=0.9:0.85:55:0.22,apad,atrim=duration=1[a];
   [4:a]atrim=start=0.21,asetpts=PTS-STARTPTS,aresample=44100,atempo=1.12,apad,atrim=duration=1[b];
   [5:a]atrim=start=0.16,asetpts=PTS-STARTPTS,aresample=44100,atempo=1.22,apad,atrim=duration=1[c];
   [a][b][c]concat=n=3:v=0:a=1,highpass=f=90,acompressor=threshold=0.07:ratio=3:attack=4:release=60:makeup=4,alimiter=limit=0.9:latency=1[s]' \
  -map '[v]' -map '[s]' -c:v libx264 -crf 18 -c:a aac -b:a 128k -movflags +faststart "$out/calls.mp4"
extract() {
  ffmpeg -loglevel error -y -i "$out/calls.mp4" -ss "$2" -t "$3" -vn -ar 24000 -ac 1 "assets/voice/$1.wav"
}
extract great 0 0.53
extract NICE 1 0.54
extract bad 2 0.41
montage "$g"/chromium{0,50,100,150,200,250,300,350,400}.png -tile 3x -geometry +3+3 -background '#10161b' -quality 90 "$out/venues.jpg"
montage "$g"/chromiumhit{300,301,399,400}.png -tile 4x -geometry +3+3 -background '#10161b' -quality 90 "$out/edges.jpg"
montage "$g"/chromium{874,result874}.png -tile 2x -geometry +3+3 -background '#10161b' -quality 90 "$out/hud.jpg"
