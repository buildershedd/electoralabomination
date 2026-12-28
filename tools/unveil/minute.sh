#!/bin/sh
# The minute-long film: minute.sh <recording of the Zarathustra fanfare> <work folder> <out.mp4>
# The recording plays from its second trumpet call (36.55 s) to the end of the last chord (101.3 s), 8% quicker at the
# same pitch so that it is a minute with nothing cut out. minute.js has the times it turns at.
set -e
here=$(dirname "$0")
ffmpeg -loglevel error -y -ss 36.55 -t 64.75 -i "$1" -af "rubberband=tempo=1.07917:transients=crisp:window=long,volume=0.85,afade=t=in:d=0.35,apad,atrim=0:60,afade=t=out:st=59.4:d=0.6" -ar 48000 "$2/minute.wav"
node "$here/render.cjs" minute "$2/minute"
ffmpeg -loglevel error -y -framerate 60 -i "$2/minute/%05d.jpg" -i "$2/minute.wav" -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p -vf scale=out_color_matrix=bt709:out_range=tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -movflags +faststart -t 60 "$3"
