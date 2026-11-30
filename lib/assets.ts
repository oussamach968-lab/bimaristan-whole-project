/**
 * Photographic assets exported from the Figma file.
 *
 * ⚠️ These Figma MCP URLs expire ~7 days after export.
 * Run `bash scripts/download-figma-assets.sh` once, then flip
 * USE_LOCAL_ASSETS to true (files land in /public/images).
 */
const USE_LOCAL_ASSETS = false;

const remote = {
  heroImage:
    "https://www.figma.com/api/mcp/asset/9e520b60-b93d-4b92-a9a7-38b1968e5945",
  loginShowcase:
    "https://www.figma.com/api/mcp/asset/506b3b87-29fd-4c18-887e-0425aa2d9e1f",
  courseCardio:
    "https://www.figma.com/api/mcp/asset/c1f5cd82-243e-4a90-af35-7f55225620a4",
  coursePhysio:
    "https://www.figma.com/api/mcp/asset/d080e432-d3c5-4afd-b3e3-9342c1e68c05",
  courseNeuro:
    "https://www.figma.com/api/mcp/asset/5bd6b195-9558-4217-b7e0-5659046541b9",
  courseRadio:
    "https://www.figma.com/api/mcp/asset/b52d6418-7779-42c3-8cec-f5b01163fd59",
  avatar:
    "https://www.figma.com/api/mcp/asset/b5ae5188-8c02-4a42-8109-90e6b3d8e3a8",
  activityThumb:
    "https://www.figma.com/api/mcp/asset/86346761-eb27-4f25-ab16-e0d379214654",
  sessionIllustration:
    "https://www.figma.com/api/mcp/asset/f859c600-c99e-406f-ad4e-65eac5d39978",
  ecgDiagram:
    "https://www.figma.com/api/mcp/asset/50ce68e9-568c-4e75-8c29-88734dec3f58",
  courseHeartHero:
    "https://www.figma.com/api/mcp/asset/098ad11b-e5e7-48c9-8a18-3090dc3df4b6",
  courseNeurology:
    "https://www.figma.com/api/mcp/asset/f4c49205-91a4-4956-a2f2-80e51d59c424",
  coursePediatrics:
    "https://www.figma.com/api/mcp/asset/3f810cfc-9fd3-46c2-b8d2-1bd408656adc",
  coursePharmacology:
    "https://www.figma.com/api/mcp/asset/78fc4244-be8b-4f12-8e8b-237540d1348f",
  coursePathology:
    "https://www.figma.com/api/mcp/asset/493438e3-a702-4ee7-a395-0f5da017fba8",
  coursePreviewVideo:
    "https://www.figma.com/api/mcp/asset/242b3dc0-dabf-4984-9b8f-5c28d672aa5f",
  packInternalMedicine:
    "https://www.figma.com/api/mcp/asset/14130992-9744-417d-aa0f-64408ab83533",
  packSurgical:
    "https://www.figma.com/api/mcp/asset/ad492774-8b58-4f7a-923e-e9f13f4fefd6",
  packPediatrics:
    "https://www.figma.com/api/mcp/asset/3e39c83a-8493-40dd-8864-0613e91d1387",
  courseEcg:
    "https://www.figma.com/api/mcp/asset/68329706-dae3-41f4-bbc4-6507d2653c12",
  courseRadiology:
    "https://www.figma.com/api/mcp/asset/2d777c97-f2f8-495b-9e6e-d59df16d6533",
  courseEmergency:
    "https://www.figma.com/api/mcp/asset/317b9eea-02d2-4795-894a-4c1a63f9040e",
  courseDetailPoster:
    "https://www.figma.com/api/mcp/asset/99140e9b-bd3e-4c30-b3c5-05f3cefc87d2",
  instructorVance:
    "https://www.figma.com/api/mcp/asset/292e455c-1898-48ab-8695-f0c863806fdd",
} as const;

const local = {
  heroImage: "/images/hero.jpg",
  loginShowcase: "/images/login-showcase.jpg",
  courseCardio: "/images/course-cardiologie.jpg",
  coursePhysio: "/images/course-physiologie.jpg",
  courseNeuro: "/images/course-neurologie.jpg",
  courseRadio: "/images/course-radiologie.jpg",
  avatar: "/images/avatar.jpg",
  activityThumb: "/images/activity-thumb.jpg",
  sessionIllustration: "/images/session-illustration.jpg",
  ecgDiagram: "/images/ecg-diagram.jpg",
  courseHeartHero: "/images/course-heart-hero.jpg",
  courseNeurology: "/images/course-neurology.jpg",
  coursePediatrics: "/images/course-pediatrics.jpg",
  coursePharmacology: "/images/course-pharmacology.jpg",
  coursePathology: "/images/course-pathology.jpg",
  coursePreviewVideo: "/images/course-preview-video.jpg",
  packInternalMedicine: "/images/pack-internal-medicine.jpg",
  packSurgical: "/images/pack-surgical.jpg",
  packPediatrics: "/images/pack-pediatrics.jpg",
  courseEcg: "/images/course-ecg.jpg",
  courseRadiology: "/images/course-radiology.jpg",
  courseEmergency: "/images/course-emergency.jpg",
  courseDetailPoster: "/images/course-detail-poster.jpg",
  instructorVance: "/images/instructor-vance.jpg",
} as const;

export const assets = USE_LOCAL_ASSETS ? local : remote;
