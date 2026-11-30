#!/usr/bin/env bash
# Downloads the photographic assets exported from the Figma MCP server into
# /public/images, so the app no longer depends on the temporary Figma CDN
# (links expire ~7 days after export).
#
# After running: set USE_LOCAL_ASSETS = true in lib/assets.ts and remove the
# www.figma.com remotePattern from next.config.ts.
set -euo pipefail
cd "$(dirname "$0")/../public/images"

declare -A ASSETS=(
  ["hero.jpg"]="https://www.figma.com/api/mcp/asset/9e520b60-b93d-4b92-a9a7-38b1968e5945"
  ["login-showcase.jpg"]="https://www.figma.com/api/mcp/asset/506b3b87-29fd-4c18-887e-0425aa2d9e1f"
  ["course-cardiologie.jpg"]="https://www.figma.com/api/mcp/asset/c1f5cd82-243e-4a90-af35-7f55225620a4"
  ["course-physiologie.jpg"]="https://www.figma.com/api/mcp/asset/d080e432-d3c5-4afd-b3e3-9342c1e68c05"
  ["course-neurologie.jpg"]="https://www.figma.com/api/mcp/asset/5bd6b195-9558-4217-b7e0-5659046541b9"
  ["course-radiologie.jpg"]="https://www.figma.com/api/mcp/asset/b52d6418-7779-42c3-8cec-f5b01163fd59"
  ["avatar.jpg"]="https://www.figma.com/api/mcp/asset/b5ae5188-8c02-4a42-8109-90e6b3d8e3a8"
  ["activity-thumb.jpg"]="https://www.figma.com/api/mcp/asset/86346761-eb27-4f25-ab16-e0d379214654"
  ["session-illustration.jpg"]="https://www.figma.com/api/mcp/asset/f859c600-c99e-406f-ad4e-65eac5d39978"
  ["ecg-diagram.jpg"]="https://www.figma.com/api/mcp/asset/50ce68e9-568c-4e75-8c29-88734dec3f58"
  ["course-heart-hero.jpg"]="https://www.figma.com/api/mcp/asset/098ad11b-e5e7-48c9-8a18-3090dc3df4b6"
  ["course-neurology.jpg"]="https://www.figma.com/api/mcp/asset/f4c49205-91a4-4956-a2f2-80e51d59c424"
  ["course-pediatrics.jpg"]="https://www.figma.com/api/mcp/asset/3f810cfc-9fd3-46c2-b8d2-1bd408656adc"
  ["course-pharmacology.jpg"]="https://www.figma.com/api/mcp/asset/78fc4244-be8b-4f12-8e8b-237540d1348f"
  ["course-pathology.jpg"]="https://www.figma.com/api/mcp/asset/493438e3-a702-4ee7-a395-0f5da017fba8"
  ["course-preview-video.jpg"]="https://www.figma.com/api/mcp/asset/242b3dc0-dabf-4984-9b8f-5c28d672aa5f"
  ["pack-internal-medicine.jpg"]="https://www.figma.com/api/mcp/asset/14130992-9744-417d-aa0f-64408ab83533"
  ["pack-surgical.jpg"]="https://www.figma.com/api/mcp/asset/ad492774-8b58-4f7a-923e-e9f13f4fefd6"
  ["pack-pediatrics.jpg"]="https://www.figma.com/api/mcp/asset/3e39c83a-8493-40dd-8864-0613e91d1387"
  ["course-ecg.jpg"]="https://www.figma.com/api/mcp/asset/68329706-dae3-41f4-bbc4-6507d2653c12"
  ["course-radiology.jpg"]="https://www.figma.com/api/mcp/asset/2d777c97-f2f8-495b-9e6e-d59df16d6533"
  ["course-emergency.jpg"]="https://www.figma.com/api/mcp/asset/317b9eea-02d2-4795-894a-4c1a63f9040e"
  ["course-detail-poster.jpg"]="https://www.figma.com/api/mcp/asset/99140e9b-bd3e-4c30-b3c5-05f3cefc87d2"
  ["instructor-vance.jpg"]="https://www.figma.com/api/mcp/asset/292e455c-1898-48ab-8695-f0c863806fdd"
)

for name in "${!ASSETS[@]}"; do
  echo "→ $name"
  curl -fsSL "${ASSETS[$name]}" -o "$name"
done
echo "Done. Now set USE_LOCAL_ASSETS = true in lib/assets.ts"
