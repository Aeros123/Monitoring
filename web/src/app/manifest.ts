import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AquaSense — Monitoring Kualitas Air",
    short_name: "AquaSense",
    description: "Monitoring, analisis WQI, dan prediksi kualitas air berbasis IoT.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f1f5f9",
    theme_color: "#0f766e",
  };
}
