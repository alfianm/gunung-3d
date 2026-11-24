#!/bin/sh
# Gabungkan frame semua adegan (urutan tools/scenes.json) menjadi satu MP4 1080p 30fps.
# sh tools/encode.sh [cook/video] [cook/final/gunung-3d.mp4]
set -e
SRC=${1:-cook/video}
OUT=${2:-cook/final/gunung-3d.mp4}
mkdir -p "$(dirname "$OUT")"
SEQ=$(mktemp -d)
i=0
for s in $(node -e "for (const s of require('./tools/scenes.json')) console.log(s.name)"); do
  for f in "$SRC/$s"/f*.jpg; do ln -s "$PWD/$f" "$SEQ/$(printf %05d $i).jpg"; i=$((i + 1)); done
done
ffmpeg -loglevel error -y -framerate 30 -i "$SEQ/%05d.jpg" -vf "scale=in_range=pc:out_range=tv,format=yuv420p" -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset slow -crf 18 -movflags +faststart "$OUT"
rm -r "$SEQ"
echo "frame masuk: $i"
ffprobe -v error -show_entries stream=width,height,r_frame_rate,nb_frames,pix_fmt -show_entries format=duration,size -of default=nw=1 "$OUT"
