#!/usr/bin/env bash
# Compress textures in public/assets/textures using BasisU (or gltf-pipeline)
# Requires basisu installed and available in PATH.

SRC_DIR="public/assets/textures"
DST_DIR="$SRC_DIR/compressed"
mkdir -p "$DST_DIR"

for img in "$SRC_DIR"/*.{png,jpg,jpeg}; do
  [ -f "$img" ] || continue
  fname=$(basename "$img")
  # output .ktx2
  basisu -ktx2 -mipmap -q 1 -output_file "$DST_DIR/${fname%.*}.ktx2" "$img"
  echo "compressed $fname"
done

# optionally remove original files after verifying
# rm "$SRC_DIR"/*.{png,jpg,jpeg}

echo "Compression complete."
