#!/bin/zsh
# Frame sheets and sound files for the site, from the trimmed clips.
#   tools/build-sheets.sh        both languages
#   tools/build-sheets.sh en     one of them (zh or en)
# Each sheet holds every frame of one clip. Several sizes are made so small cards
# load small frames and big cards stay sharp; sheets stay within 4096 px wide.
set -e
cd "$(dirname "$0")/.."
TIERS=(192 384 576 768)

# The clips in order, by the name each one has on the site.
# zh: alphabet-1 … alphabet-26
ZH=(a b c d e f g h i j k l m n o p q r s t u v w x y z)
# en: the numbers in assets/en/footage/recording-list.docx; en/en.js has the IPA for each name
CONSONANTS=(p b t d k g f v th dh s z sh zh h ch jh m n ng l r y w)   # C-1 … C-24
MONOPHTHONGS=(iy ih eh ae aa ao uh uw ah ax er axr)                   # M-1 … M-12
DIPHTHONGS=(ey ay oy aw ow)                                           # D-1 … D-5

columns() { local c=$(( 4096 / $1 )); (( c > 8 )) && c=8; echo $c }

start() {  # start <language> <JPEG quality, 2 best>
  out=assets/$1; quality=$2; frames=""; tiers=""
  mkdir -p $out/sound
  for t in $TIERS; do
    mkdir -p $out/sheets/$t
    tiers="$tiers $t: { cols: $(columns $t) },"
  done
}

add() {  # add <clip> <name>
  local src=$1 name=$2 n t cols rows
  n=$(ffmpeg -nostdin -i $src -map 0:v:0 -c copy -f null - 2>&1 | grep -oE 'frame= *[0-9]+' | tail -1 | tr -dc 0-9)
  frames="$frames $name: $n,"
  for t in $TIERS; do
    cols=$(columns $t)
    rows=$(( (n + cols - 1) / cols ))
    ffmpeg -nostdin -hide_banner -loglevel error -y -i $src \
      -vf "scale=${t}:$(( t * 3 / 4 )):flags=lanczos,tile=${cols}x${rows}" -frames:v 1 -q:v $quality $out/sheets/$t/$name.jpg
  done
  ffmpeg -nostdin -hide_banner -loglevel error -y -i $src -map 0:a:0 -c:a copy -map_metadata -1 -movflags +faststart $out/sound/$name.m4a
}

finish() { echo "window.SHEETS = { fps: 30, tiers: {$tiers }, frames: {$frames } };" > $out/sheets/manifest.js }

build_zh() {
  start zh 3
  for i in {1..$#ZH}; do add assets/zh/footage/alphabet-$i.mp4 $ZH[i]; done
  finish
}

build_en() {
  start en 5  # finer-grained footage: at 3 it weighs twice as much and looks no better
  for i in {1..$#CONSONANTS}; do add assets/en/footage/consonants/C-$i.mp4 $CONSONANTS[i]; done
  for i in {1..$#MONOPHTHONGS}; do add assets/en/footage/monophthongs/M-$i.mp4 $MONOPHTHONGS[i]; done
  for i in {1..$#DIPHTHONGS}; do add assets/en/footage/diphthongs/D-$i.mp4 $DIPHTHONGS[i]; done
  finish
}

(( $# )) || set -- zh en
for language in "$@"; do
  case $language in
    zh|en) build_$language ;;
    *) echo "unknown language: $language (zh or en)" >&2; exit 1 ;;
  esac
done
