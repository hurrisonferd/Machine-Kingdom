import { ROUTES } from "../data/routes.js";

function normalize(input) {
  return String(input || "").trim().replace(/^#\/?/, "").replace(/^\//, "").toLowerCase();
}

export function createRouter() {
  const byId = new Map(ROUTES.map((route) => [route.route_id, route]));
  const aliases = new Map();
  for (const route of ROUTES) {
    aliases.set(route.route_id.toLowerCase(), route.route_id);
    for (const alias of route.aliases) aliases.set(normalize(alias), route.route_id);
  }
  let current = "BOOT";
  const history = ["BOOT"];

  function resolve(input) {
    const key = normalize(input);
    if (!key) return { status: "OK", route_id: "BOOT" };
    const routeId = aliases.get(key) || (byId.has(String(input).toUpperCase()) ? String(input).toUpperCase() : null);
    if (!routeId || !byId.has(routeId)) {
      return { status: "HOLD", route_id: current, reason: `Unknown route: ${input}` };
    }
    return { status: "OK", route_id: routeId };
  }

  function navigate(input) {
    const result = resolve(input);
    if (result.status === "OK") {
      if (result.route_id !== current) {
        current = result.route_id;
        history.push(current);
      }
    }
    return { ...result, history: [...history] };
  }

  function back() {
    if (history.length > 1) history.pop();
    current = history[history.length - 1];
    return { status: "OK", route_id: current, history: [...history] };
  }

  return {
    resolve,
    navigate,
    back,
    snapshot: () => ({ route_id: current, history: [...history] }),
    routes: ROUTES
  };
}
