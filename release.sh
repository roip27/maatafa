#!/bin/sh
# ./release.sh 1.9 : copies src/ to r/1.9/ and points index.html at it, so a page and its code are always of one version.
# The last five versions stay, for phones that still hold an older page. gift-data.js is shared by all versions.
set -e; cd "$(dirname "$0")"; test -n "$1"; rm -rf "r/$1"; mkdir -p "r/$1"
cp src/*.js src/ui.css "r/$1/"
cp src/gift-engine.js .   # read by the monthly update of the amounts
D=$(grep -o 'gift-data.js?v=[0-9a-z]*' index.html); sed "s/@VER@/$1/g;s/gift-data.js?v=[0-9a-z]*/$D/" src/index.html > index.html
ls -1 r | sort -V | head -n -5 | while read v; do rm -rf "r/$v"; done
