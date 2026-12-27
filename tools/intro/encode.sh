#!/bin/sh
# The films as the app plays them, from rendered frames and the score: encode.sh <frames> <sound.wav> <out without ending>
# VP9 and Opus for the apps and most browsers, H.264 and AAC for the rest. A keyframe each second, so it can start anywhere.
set -e
ffmpeg -loglevel error -y -framerate 60 -i "$1/%05d.jpg" -i "$2" -c:v libvpx-vp9 -b:v 3600k -crf 33 -g 60 -row-mt 1 -tile-columns 2 -threads 4 -deadline good -cpu-used 4 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -vf scale=out_color_matrix=bt709:out_range=tv -c:a libopus -b:a 128k -shortest "$3.webm"
ffmpeg -loglevel error -y -framerate 60 -i "$1/%05d.jpg" -i "$2" -c:v libx264 -preset slow -crf 24 -maxrate 6M -bufsize 12M -g 60 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -vf scale=out_color_matrix=bt709:out_range=tv -c:a aac -b:a 160k -movflags +faststart -shortest "$3.mp4"
