/**
 * Global configuration for the Singapore COE Price Tracker.
 * Replace SPLINE_SCENE_URL with your published Spline (.splinecode) URL,
 * or pass ?spline=https://prod.spline.design/.../scene.splinecode in the URL.
 */
window.COE_CONFIG = {
  // Example: "https://prod.spline.design/YOUR-SCENE-ID/scene.splinecode"
  SPLINE_SCENE_URL: "",
  SPLINE_VIEWER_CDN: "https://unpkg.com/@splinetool/viewer@1.9.59/build/spline-viewer.js",
  MOBILE_BREAKPOINT_PX: 768,
  CSV_PATHS: {
    results: "./data/coe_results.csv"
  },
  CATEGORIES: ["A", "B", "C", "D", "E"],
  CATEGORY_META: {
    A: { name: "Cat A", label: "Category A", description: "Cars <= 1,600cc & 97kW (EV <= 110kW)", color: "#38BDF8" },
    B: { name: "Cat B", label: "Category B", description: "Cars > 1,600cc or 97kW (EV > 110kW)", color: "#F59E0B" },
    C: { name: "Cat C", label: "Category C", description: "Goods Vehicles & Buses", color: "#A78BFA" },
    D: { name: "Cat D", label: "Category D", description: "Motorcycles", color: "#34D399" },
    E: { name: "Cat E", label: "Category E", description: "Open Category (All except motorcycles)", color: "#FB7185" }
  }
};
