#!/usr/bin/env bash
set -eu
# Dry, then in music, same word at 360ms, boost, then Nice and Bad.
ffmpeg -y -loglevel error -i docs/finale/before.wav -i assets/voice/great.wav \
 -i assets/voice/NICE.wav -i assets/voice/bad.wav -i assets/bgm/east-side.mp3 \
 -f lavfi -i 'sine=frequency=630:duration=0.084' \
 -filter_complex '
 [0:a]asplit=2[o1][o2]; [1:a]asplit=6[a][b][c][d][e][f];
 [a]adelay=800:all=1[a1];[o2]adelay=1800:all=1[o3];[b]adelay=2600:all=1[b1];
 [c]adelay=3500:all=1[c1];[d]adelay=3860:all=1[d1];
 [e]adelay=4700:all=1[e1];[f]adelay=5700:all=1[f1];
 [5:a]adelay=4790:all=1[tone];[2:a]adelay=5060:all=1[nice];[3:a]adelay=6060:all=1[bad];
 [4:a]atrim=start=12:duration=5.3,asetpts=PTS-STARTPTS,volume=.4,adelay=1550:all=1[music];
 [o1][a1][o3][b1][c1][d1][e1][f1][tone][nice][bad][music]amix=inputs=12:normalize=0,alimiter=limit=0.9:level=0:latency=1[m]' \
 -map '[m]' -ar 24000 -ac 1 docs/finale/mix.wav
