export function installNetworkProbe() {
  if (window.__MKWEB_NETWORK_PROBE__) return window.__MKWEB_NETWORK_PROBE__;
  const calls = [];
  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (...args) {
      calls.push({ kind: "fetch", target: String(args[0]) });
      return originalFetch.apply(this, args);
    };
  }
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    calls.push({ kind: "xhr", target: String(url) });
    return originalOpen.call(this, method, url, ...rest);
  };
  if (navigator.sendBeacon) {
    const originalBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      calls.push({ kind: "beacon", target: String(url) });
      return originalBeacon(url, data);
    };
  }
  if (typeof WebSocket === "function") {
    const OriginalWebSocket = WebSocket;
    window.WebSocket = function (url, protocols) {
      calls.push({ kind: "websocket", target: String(url) });
      return new OriginalWebSocket(url, protocols);
    };
    window.WebSocket.prototype = OriginalWebSocket.prototype;
  }
  const probe = {
    calls,
    count: () => calls.length,
    external: () => calls.filter((call) => {
      try {
        const url = new URL(call.target, location.href);
        return url.origin !== location.origin;
      } catch (_) {
        return true;
      }
    }),
    reset: () => { calls.length = 0; }
  };
  window.__MKWEB_NETWORK_PROBE__ = probe;
  return probe;
}

export function safeText(value) {
  return String(value ?? "");
}

export function isExternalUrl(value) {
  try {
    return new URL(value, location.href).origin !== location.origin;
  } catch (_) {
    return true;
  }
}
