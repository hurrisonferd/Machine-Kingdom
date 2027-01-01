export const ROUTES = [
  { route_id: "BOOT", label: "Boot", description: "System state", aliases: ["/", "boot", "home"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "KINGDOM", label: "Kingdom", description: "Approved projects", aliases: ["kingdom", "projects"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "MEMBERS", label: "Members", description: "Approved capsules", aliases: ["members", "elves"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "CHAT", label: "Chat", description: "Authored dialogue", aliases: ["chat", "dialogue"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "ARTIFACTS", label: "Artifacts", description: "Local storage", aliases: ["artifacts", "files"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "RESOURCES", label: "Resources", description: "Provider and limits", aliases: ["resources", "status"], effect_authority: "NONE", unknown_policy: "HOLD" },
  { route_id: "SETTINGS", label: "Settings", description: "Local preferences", aliases: ["settings", "preferences"], effect_authority: "NONE", unknown_policy: "HOLD" }
];

export const PROJECTS = [
  { project_id: "Embodiment", name: "Embodiment", summary: "Shared digital and physical embodiment research.", status: "RESEARCH" },
  { project_id: "GemCore", name: "GemCore", summary: "Original layered gem puzzle game.", status: "PROJECT_HOME" },
  { project_id: "HeartTech", name: "HeartTech", summary: "Personal AI character creation and portable conversation continuity.", status: "PROJECT_HOME" },
  { project_id: "PachinkoBounce", name: "Pachinko Bounce", summary: "Android-first 3D marble arcade roguelite.", status: "PROJECT_HOME" }
];
