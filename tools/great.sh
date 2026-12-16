#!/usr/bin/env bash
# Keep the release of /t/ before the following vowel. End before /i/.
set -eu
ffmpeg -y -loglevel error -f lavfi -i 'flite=text=Great tea!:voice=slt' \
  -filter_complex '
    asplit[v][t];
    [v]atrim=start=0.233:end=0.475,asetpts=PTS-STARTPTS,highpass=f=85,acompressor=threshold=0.09:ratio=2:attack=4:release=50:makeup=2.1,afade=t=out:st=0.215:d=0.025[vowel];
    [t]atrim=start=0.502:end=0.618,asetpts=PTS-STARTPTS,highpass=f=1800,volume=7,afade=t=out:st=0.09:d=0.024[release];
    [vowel][release]concat=n=2:v=0:a=1,asetrate=16900,aresample=24000,alimiter=limit=0.80:level=0:latency=1[out]' \
  -map '[out]' -ac 1 assets/voice/great.wav
