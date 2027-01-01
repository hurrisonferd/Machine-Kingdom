export const RELATION_TYPES = ["OWNS", "CONTAINS", "DEPENDS_ON", "BELONGS_TO", "SUPERSEDES", "LOCATED_IN", "HAS_ROLE", "HAS_STATUS"];

const ALIASES = new Map([
  ["owns", "OWNS"], ["own", "OWNS"], ["contains", "CONTAINS"], ["contain", "CONTAINS"],
  ["depends on", "DEPENDS_ON"], ["depends_on", "DEPENDS_ON"], ["depends", "DEPENDS_ON"],
  ["belongs to", "BELONGS_TO"], ["belongs_to", "BELONGS_TO"], ["belongs", "BELONGS_TO"],
  ["supersedes", "SUPERSEDES"], ["replaces", "SUPERSEDES"],
  ["located in", "LOCATED_IN"], ["located_in", "LOCATED_IN"], ["lives in", "LOCATED_IN"],
  ["has role", "HAS_ROLE"], ["has_role", "HAS_ROLE"], ["role", "HAS_ROLE"],
  ["has status", "HAS_STATUS"], ["has_status", "HAS_STATUS"], ["status", "HAS_STATUS"]
]);

export function normalizeRelation(value) {
  const key = String(value || "").toLowerCase().trim().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  return ALIASES.get(key) || ALIASES.get(key.replaceAll(" ", "_")) || null;
}

function recordNode(record) {
  return {
    fact_id: record.fact_id,
    owner: record.owner,
    subject: record.subject,
    predicate: record.predicate,
    value: record.value,
    current: record.current !== false,
    provenance: record.provenance || "UNKNOWN",
    content_class: record.content_class || "TEXT"
  };
}

export function buildGraph(records = []) {
  const nodes = new Map();
  const edges = [];
  for (const record of records) {
    if (!record?.fact_id) continue;
    nodes.set(record.fact_id, recordNode(record));
    for (const relation of record.relations || []) {
      const type = normalizeRelation(relation.type || relation.relation);
      const target = relation.target || relation.to || relation.value;
      if (!type || !target) continue;
      edges.push({
        from: record.fact_id,
        relation: type,
        to: String(target),
        support_ids: [record.fact_id],
        provenance: record.provenance || "UNKNOWN",
        owner: record.owner,
        current: record.current !== false,
        source_subject: record.subject,
        source_predicate: record.predicate
      });
    }
    if (record.supersedes) {
      edges.push({
        from: record.fact_id,
        relation: "SUPERSEDES",
        to: record.supersedes,
        support_ids: [record.fact_id, record.supersedes],
        provenance: record.provenance || "UNKNOWN",
        owner: record.owner,
        current: record.current !== false,
        source_subject: record.subject,
        source_predicate: record.predicate
      });
    }
  }
  return { schema_version: "mkweb.relationship-graph.v1", nodes: [...nodes.values()], edges };
}

function adjacency(graph) {
  const map = new Map();
  for (const edge of graph.edges) {
    if (!map.has(edge.from)) map.set(edge.from, []);
    map.get(edge.from).push(edge);
  }
  return map;
}

export function queryRelations(records, { subject = null, predicate = null, relation = null, owner = null, maxDepth = 3 } = {}) {
  const graph = buildGraph(records);
  const wanted = normalizeRelation(relation);
  const starts = graph.nodes.filter((node) => {
    if (owner && node.owner !== owner) return false;
    if (subject && !String(node.subject).toLowerCase().includes(String(subject).toLowerCase())) return false;
    if (predicate && !String(node.predicate).toLowerCase().includes(String(predicate).toLowerCase())) return false;
    return true;
  });
  const byId = new Map(graph.nodes.map((node) => [node.fact_id, node]));
  const matches = [];
  const visited = new Set();
  const queue = starts.map((node) => ({ id: node.fact_id, depth: 0, path: [node.fact_id], support: [node.fact_id] }));
  while (queue.length) {
    const current = queue.shift();
    if (current.depth > maxDepth) continue;
    const key = `${current.id}:${current.depth}`;
    if (visited.has(key)) continue;
    visited.add(key);
    for (const edge of adjacency(graph).get(current.id) || []) {
      if (wanted && edge.relation !== wanted) continue;
      const path = [...current.path, edge.to];
      const support = [...new Set([...current.support, ...edge.support_ids, ...(byId.has(edge.to) ? [edge.to] : [])])];
      matches.push({
        from: current.id,
        relation: edge.relation,
        to: edge.to,
        target_known: byId.has(edge.to),
        target: byId.get(edge.to) || null,
        depth: current.depth + 1,
        path,
        support_ids: support,
        provenance: edge.provenance,
        current: edge.current,
        basis: "EXPLICIT_RELATION"
      });
      if (byId.has(edge.to)) queue.push({ id: edge.to, depth: current.depth + 1, path, support });
    }
  }
  return {
    schema_version: "mkweb.relationship-query.v1",
    query: { subject, predicate, relation: wanted, owner, max_depth: maxDepth },
    matches,
    missing_links: matches.filter((match) => !match.target_known).map((match) => ({ from: match.from, relation: match.relation, to: match.to, support_ids: match.support_ids })),
    stale_edges: graph.edges.filter((edge) => !edge.current).map((edge) => ({ from: edge.from, relation: edge.relation, to: edge.to, support_ids: edge.support_ids })),
    claim: "ONLY_EXPLICIT_RELATIONSHIPS; lexical similarity and proximity are not proof"
  };
}

export function detectCycles(records) {
  const graph = buildGraph(records);
  const map = adjacency(graph);
  const visiting = new Set();
  const visited = new Set();
  const cycles = [];
  function visit(id, path) {
    if (visiting.has(id)) {
      cycles.push([...path.slice(path.indexOf(id)), id]);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const edge of map.get(id) || []) {
      if (graph.nodes.some((node) => node.fact_id === edge.to)) visit(edge.to, [...path, edge.to]);
    }
    visiting.delete(id);
    visited.add(id);
  }
  for (const node of graph.nodes) visit(node.fact_id, [node.fact_id]);
  return { schema_version: "mkweb.graph-cycle-check.v1", cycles, acyclic: cycles.length === 0 };
}

export function detectGraphContradictions(records) {
  const current = new Map();
  const contradictions = [];
  for (const record of records) {
    if (record.current === false) continue;
    const key = `${record.owner}|${record.subject}|${record.predicate}`;
    if (current.has(key) && String(current.get(key).value) !== String(record.value)) {
      contradictions.push({
        key,
        first: { fact_id: current.get(key).fact_id, value: current.get(key).value },
        second: { fact_id: record.fact_id, value: record.value },
        support_ids: [current.get(key).fact_id, record.fact_id]
      });
    } else {
      current.set(key, record);
    }
  }
  return { schema_version: "mkweb.graph-contradiction-check.v1", contradictions, consistent: contradictions.length === 0 };
}

export function derive(records, { subject, predicate, relation, owner = null, maxDepth = 3 } = {}) {
  const result = queryRelations(records, { subject, predicate, relation, owner, maxDepth });
  return {
    schema_version: "mkweb.bounded-inference.v1",
    derived: result.matches.map((match) => ({
      conclusion: `${match.from} ${match.relation} ${match.to}`,
      relation: match.relation,
      support_ids: match.support_ids,
      basis: "EXPLICIT_RELATION",
      confidence: match.target_known ? "SUPPORTED" : "MISSING_TARGET"
    })),
    support_ids: [...new Set(result.matches.flatMap((match) => match.support_ids))],
    missing_links: result.missing_links,
    stale_edges: result.stale_edges,
    claim: result.claim
  };
}
