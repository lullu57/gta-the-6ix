#!/usr/bin/env bash
# from the game root, run bash launch/render-media.sh with ffmpeg and cwebp on path.
set -euo pipefail
cd "$(dirname "$0")/.."

master=.exact/launch/front/The-6ix-Know-Yourself.mp4
effects=.exact/launch/crown/edit/know-fx.wav
credit=.exact/launch/crown/edit/credit.png
out=$(mktemp -d .exact/launch/render.XXXXXX)
trap 'rm -rf "$out"' EXIT
attribution='Staged in-engine footage. Map © OpenStreetMap contributors. Car Concept by Eric Chadwick © 2024 Darmstadt Graphics Group GmbH, adapted under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/.'

# use only the picture stream from the private edit. the separate stereo stem has no music.
# 60 fps and 48 khz give exactly 800 samples per frame. cap peaks before aac encoding.
audio='volume=3dB,aresample=192000,alimiter=limit=0.78:level=false:latency=true,aresample=48000'
encode() {
  local name=$1 title=$2
  shift 2
  ffmpeg -v error -xerror -nostdin -threads 4 -i "$master" -i "$effects" "$@" \
    -map_metadata -1 -map_chapters -1 -metadata "title=The 6ix | $title" -metadata "comment=$attribution" \
    -c:v libx264 -preset slow -threads 6 -pix_fmt yuv420p -color_primaries bt709 -colorspace bt709 -color_trc iec61966-2-1 \
    -c:a aac -ar 48000 -movflags +faststart "$out/$name.mp4"
}

# crop the cinematic bars only for the postcards and restore the map attribution.
preview() {
  local name=$1 title=$2 first=$3 end=$4 width=$5 poster=$6 gain=${7:-0}
  local samples=$(( (end - first) * 800 ))
  local video="[0:v]trim=start_frame=$first:end_frame=$end,setpts=PTS-STARTPTS,fps=30:round=up,crop=1760:990,scale=$width:-2:flags=lanczos,setsar=1[scene]"
  local fades="afade=t=in:ns=1440:curve=qsin,afade=t=out:ss=$((samples-6720)):ns=6720:curve=qsin"
  encode "$name" "$title" -i "$credit" -filter_complex \
    "$video;[2:v]scale=244:-2[byline];[scene][byline]overlay=W-w-3:H-h+3[clip]" \
    -map '[clip]' -map 1:a:0 -af "atrim=start_sample=$((first*800)):end_sample=$((end*800)),asetpts=PTS-STARTPTS,$fades,volume=${gain}dB,$audio" \
    -crf 21 -g 30 -maxrate 3750k -bufsize 4400k -b:a 144k
  ffmpeg -v error -nostdin -ss "$poster" -i "$out/$name.mp4" -frames:v 1 "$out/$name.png"
  cwebp -quiet -q 88 -m 6 "$out/$name.png" -o "$out/$name.webp"
}

preview drift 'Distillery District' 509 977 1280 0
# bring the quiet opening street sounds up to the other postcards' playback level.
preview yonge 'Yonge and Dundas' 0 158 1024 0 6
preview union 'Union Station' 342 508 1024 1.4
preview flight 'CN Tower' 1228 1478 1152 2.1

encode trailer Toronto -map 0:v:0 -map 1:a:0 -af "$audio" -crf 19 -g 90 -maxrate 10M -bufsize 12M -b:a 224k
mv "$out/"*.mp4 "$out/"*.webp launch/public/media/
