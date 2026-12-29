import type { DatabaseSchema, ForeignKeyRelation, SchemaObject } from '../../bridge/protocol';

export const CONSTELLATION_MIN_DIAMETER = 36;
export const CONSTELLATION_MAX_DIAMETER = 88;
export const CONSTELLATION_NODE_GAP = 28;
export const CONSTELLATION_HALO_PADDING = 36;
export const CONSTELLATION_HALO_GAP = 64;
export const CONSTELLATION_MAX_SINGLE_COMPONENT_SIZE = 18;

const TARGET_COMMUNITY_SIZE = 15;
const MAX_COMMUNITY_SIZE = 20;
const MIN_HUB_DEGREE = 3;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const COLLISION_SAFETY_MARGIN = 2;
const MAX_NODE_COLLISION_PASSES = 160;
const MAX_HALO_COLLISION_PASSES = 160;
const MAX_LOUVAIN_LEVELS = 12;
const MAX_LOUVAIN_SWEEPS = 12;
const MODULARITY_EPSILON = 1e-9;

export type ConstellationClusterKind = 'schema' | 'core' | 'views' | 'isolated';

export interface ConstellationKeySummary {
  pkCount: number;
  fkCount: number;
  ukCount: number;
  relationCount: number;
}

export interface ConstellationNodeModel {
  id: string;
  schemaObject: SchemaObject;
  clusterId: string;
  clusterLabel: string;
  clusterKind: ConstellationClusterKind;
  inDegree: number;
  outDegree: number;
  degree: number;
  diameter: number;
  radius: number;
  isHub: boolean;
  keySummary: ConstellationKeySummary;
  /** Top-left React Flow X coordinate (`cx - diameter / 2`). */
  x: number;
  /** Top-left React Flow Y coordinate (`cy - diameter / 2`). */
  y: number;
  /** Node center X coordinate in canvas space. */
  cx: number;
  /** Node center Y coordinate in canvas space. */
  cy: number;
}

export interface ConstellationClusterHalo {
  id: string;
  label: string;
  kind: ConstellationClusterKind;
  objectIds: string[];
  hubObjectId: string;
  cx: number;
  cy: number;
  radius: number;
}

export interface ConstellationEdgeModel {
  id: string;
  source: string;
  target: string;
  relations: ForeignKeyRelation[];
  relationCount: number;
  isSelfLoop: boolean;
  isCrossCluster: boolean;
  labelText: string;
}

export interface ConstellationBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface ConstellationLayoutResult {
  nodes: ConstellationNodeModel[];
  nodeById: Map<string, ConstellationNodeModel>;
  edges: ConstellationEdgeModel[];
  clusters: ConstellationClusterHalo[];
  adjacencyMap: Map<string, Set<string>>;
  connectedEdgeIdsByObject: Map<string, Set<string>>;
  hubObjectIds: Set<string>;
  showSchemaPrefix: boolean;
  tableCount: number;
  viewCount: number;
  relationCount: number;
  bounds: ConstellationBounds;
}

interface ObjectMetrics {
  inDegree: number;
  outDegree: number;
  degree: number;
  diameter: number;
  radius: number;
  isHub: boolean;
  keySummary: ConstellationKeySummary;
}

interface RawCluster {
  id: string;
  label: string;
  kind: ConstellationClusterKind;
  objectIds: string[];
  hubObjectId: string;
}

interface LocalPoint {
  cx: number;
  cy: number;
}

interface PositionedCluster {
  raw: RawCluster;
  localPositions: Map<string, LocalPoint>;
  radius: number;
  totalDegree: number;
  maxDegree: number;
}

interface SuperNode {
  id: number;
  members: number[];
  size: number;
  volume: number;
  canonicalKey: string;
  neighbors: Map<number, number>;
}

function compareStringsAsc(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function compareByDegreeDescThenIdAsc(
  idA: string,
  idB: string,
  degreeMap: ReadonlyMap<string, number>,
): number {
  const degDiff = (degreeMap.get(idB) ?? 0) - (degreeMap.get(idA) ?? 0);
  if (degDiff !== 0) {
    return degDiff;
  }
  return compareStringsAsc(idA, idB);
}

function formatSingleRelationLabel(relation: ForeignKeyRelation): string {
  const source = relation.sourceColumns.join(', ');
  const target = relation.targetColumns.filter(Boolean).join(', ') || 'PK';
  return `${source} → ${target}`;
}

function formatConsolidatedEdgeLabel(relations: readonly ForeignKeyRelation[]): string {
  if (relations.length === 1 && relations[0]) {
    return formatSingleRelationLabel(relations[0]);
  }
  return `${relations.length} relaciones`;
}

function computeDiameter(degree: number, maxDegree: number): number {
  if (degree <= 0 || maxDegree <= 0) {
    return CONSTELLATION_MIN_DIAMETER;
  }

  const effectiveMax = Math.max(maxDegree, MIN_HUB_DEGREE);
  const ratio = Math.min(1, degree / effectiveMax);
  const scaled =
    CONSTELLATION_MIN_DIAMETER +
    (CONSTELLATION_MAX_DIAMETER - CONSTELLATION_MIN_DIAMETER) * Math.sqrt(ratio);

  return Math.max(
    CONSTELLATION_MIN_DIAMETER,
    Math.min(CONSTELLATION_MAX_DIAMETER, Math.round(scaled)),
  );
}

function computeHubIds(
  objectIds: readonly string[],
  degreeMap: ReadonlyMap<string, number>,
  maxDegree: number,
): Set<string> {
  const hubIds = new Set<string>();
  if (maxDegree < MIN_HUB_DEGREE) {
    return hubIds;
  }

  const connectedDegrees: number[] = [];
  for (const id of objectIds) {
    const degree = degreeMap.get(id) ?? 0;
    if (degree > 0) {
      connectedDegrees.push(degree);
    }
  }

  if (connectedDegrees.length === 0) {
    return hubIds;
  }

  connectedDegrees.sort((a, b) => b - a);

  let sum = 0;
  for (const deg of connectedDegrees) {
    sum += deg;
  }
  const mean = sum / connectedDegrees.length;

  let varianceSum = 0;
  for (const deg of connectedDegrees) {
    const diff = deg - mean;
    varianceSum += diff * diff;
  }
  const stdDev = Math.sqrt(varianceSum / connectedDegrees.length);

  const topSlotCount = Math.max(2, Math.ceil(connectedDegrees.length * 0.12));
  const topSlotIndex = Math.min(topSlotCount - 1, connectedDegrees.length - 1);
  const topTierCutoff = connectedDegrees[topSlotIndex] ?? MIN_HUB_DEGREE;
  const statisticalThreshold = Math.ceil(mean + 0.5 * stdDev);
  const relativeHalfMaxThreshold = Math.ceil(maxDegree * 0.5);
  const effectiveThreshold = Math.max(
    MIN_HUB_DEGREE,
    Math.min(Math.max(topTierCutoff, statisticalThreshold), relativeHalfMaxThreshold),
  );

  for (const id of objectIds) {
    const degree = degreeMap.get(id) ?? 0;
    if (degree >= effectiveThreshold) {
      hubIds.add(id);
    }
  }

  return hubIds;
}

function buildKeySummary(obj: SchemaObject, relationCount: number): ConstellationKeySummary {
  let pkCount = 0;
  let fkCount = 0;
  let ukCount = 0;

  for (const col of obj.columns) {
    if (col.isPrimaryKey) {
      pkCount += 1;
    }
    if (col.isForeignKey) {
      fkCount += 1;
    }
    if (col.isUnique) {
      ukCount += 1;
    }
  }

  return { pkCount, fkCount, ukCount, relationCount };
}

function findConnectedComponents(
  objectIds: readonly string[],
  adjacencyMap: ReadonlyMap<string, Set<string>>,
): string[][] {
  const allowed = new Set(objectIds);
  const visited = new Set<string>();
  const sortedIds = [...objectIds].sort(compareStringsAsc);
  const components: string[][] = [];

  for (const startId of sortedIds) {
    if (visited.has(startId)) {
      continue;
    }

    const component: string[] = [];
    const queue: string[] = [startId];
    visited.add(startId);
    let head = 0;

    while (head < queue.length) {
      const current = queue[head];
      head += 1;
      if (current === undefined) {
        continue;
      }

      component.push(current);
      const neighbors = adjacencyMap.get(current);
      if (!neighbors) {
        continue;
      }

      const sortedNeighbors = Array.from(neighbors).sort(compareStringsAsc);
      for (const next of sortedNeighbors) {
        if (allowed.has(next) && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    components.push(component);
  }

  return components;
}

function pickCanonicalKey(members: readonly number[], indexToId: readonly string[]): string {
  let best = indexToId[members[0] ?? 0] ?? '';
  for (let i = 1; i < members.length; i += 1) {
    const memberIdx = members[i];
    if (memberIdx === undefined) {
      continue;
    }
    const candidate = indexToId[memberIdx] ?? '';
    if (candidate < best) {
      best = candidate;
    }
  }
  return best;
}

function runLouvainLevel(
  superNodes: readonly SuperNode[],
  totalVolume: number,
  maxClusterSize: number,
): { communities: number[][]; movedAny: boolean } {
  const count = superNodes.length;
  const communityOf = new Int32Array(count);
  const commSize = new Int32Array(count);
  const commVolume = new Float64Array(count);
  const commCanonicalKey: string[] = new Array<string>(count);

  for (let i = 0; i < count; i += 1) {
    const node = superNodes[i]!;
    communityOf[i] = i;
    commSize[i] = node.size;
    commVolume[i] = node.volume;
    commCanonicalKey[i] = node.canonicalKey;
  }

  // Visit higher-volume super-nodes first so hubs anchor early, tie-breaking by canonical ID.
  const visitOrder = superNodes
    .map((node, idx) => ({ idx, volume: node.volume, canonicalKey: node.canonicalKey }))
    .sort((a, b) => {
      if (b.volume !== a.volume) {
        return b.volume - a.volume;
      }
      return compareStringsAsc(a.canonicalKey, b.canonicalKey);
    })
    .map((entry) => entry.idx);

  let movedOverall = false;

  for (let sweep = 0; sweep < MAX_LOUVAIN_SWEEPS; sweep += 1) {
    let movedInSweep = false;

    for (const u of visitOrder) {
      const node = superNodes[u]!;
      const currentComm = communityOf[u]!;
      const nodeSize = node.size;
      const nodeVolume = node.volume;

      const weightsByComm = new Map<number, number>();
      for (const [neighborIdx, weight] of node.neighbors.entries()) {
        const neighborComm = communityOf[neighborIdx]!;
        weightsByComm.set(neighborComm, (weightsByComm.get(neighborComm) ?? 0) + weight);
      }

      const currentVolWithoutU = (commVolume[currentComm] ?? 0) - nodeVolume;
      const weightToCurrent = weightsByComm.get(currentComm) ?? 0;
      const stayScore =
        totalVolume > 0
          ? weightToCurrent - (nodeVolume * currentVolWithoutU) / totalVolume
          : weightToCurrent;

      let bestComm = currentComm;
      let bestScore = stayScore;
      let bestCanonical = commCanonicalKey[currentComm] ?? '';

      for (const [candidateComm, weightToCandidate] of weightsByComm.entries()) {
        if (candidateComm === currentComm) {
          continue;
        }
        if ((commSize[candidateComm] ?? 0) + nodeSize > maxClusterSize) {
          continue;
        }

        const candidateVol = commVolume[candidateComm] ?? 0;
        const candidateScore =
          totalVolume > 0
            ? weightToCandidate - (nodeVolume * candidateVol) / totalVolume
            : weightToCandidate;

        const diff = candidateScore - bestScore;
        const candidateCanonical = commCanonicalKey[candidateComm] ?? '';
        if (
          diff > MODULARITY_EPSILON ||
          (Math.abs(diff) <= MODULARITY_EPSILON &&
            bestComm !== currentComm &&
            candidateCanonical < bestCanonical)
        ) {
          bestComm = candidateComm;
          bestScore = candidateScore;
          bestCanonical = candidateCanonical;
        }
      }

      if (bestComm !== currentComm) {
        communityOf[u] = bestComm;
        commSize[currentComm] = (commSize[currentComm] ?? 0) - nodeSize;
        commVolume[currentComm] = (commVolume[currentComm] ?? 0) - nodeVolume;
        commSize[bestComm] = (commSize[bestComm] ?? 0) + nodeSize;
        commVolume[bestComm] = (commVolume[bestComm] ?? 0) + nodeVolume;

        if (node.canonicalKey < (commCanonicalKey[bestComm] ?? '')) {
          commCanonicalKey[bestComm] = node.canonicalKey;
        }

        movedInSweep = true;
        movedOverall = true;
      }
    }

    if (!movedInSweep) {
      break;
    }
  }

  const grouped = new Map<number, number[]>();
  for (let i = 0; i < count; i += 1) {
    const c = communityOf[i]!;
    let bucket = grouped.get(c);
    if (!bucket) {
      bucket = [];
      grouped.set(c, bucket);
    }
    bucket.push(i);
  }

  const communities = Array.from(grouped.values());
  return { communities, movedAny: movedOverall && communities.length < count };
}

function coarsenSuperNodes(
  prevNodes: readonly SuperNode[],
  communities: readonly number[][],
  indexToId: readonly string[],
): SuperNode[] {
  const superNodeToNewId = new Int32Array(prevNodes.length);
  communities.forEach((group, newId) => {
    for (const prevIdx of group) {
      superNodeToNewId[prevIdx] = newId;
    }
  });

  const nextNodes: SuperNode[] = communities.map((group, newId) => {
    const members: number[] = [];
    let volume = 0;
    for (const prevIdx of group) {
      const prev = prevNodes[prevIdx]!;
      for (const m of prev.members) {
        members.push(m);
      }
      volume += prev.volume;
    }

    return {
      id: newId,
      members,
      size: members.length,
      volume,
      canonicalKey: pickCanonicalKey(members, indexToId),
      neighbors: new Map<number, number>(),
    };
  });

  for (let prevIdx = 0; prevIdx < prevNodes.length; prevIdx += 1) {
    const prev = prevNodes[prevIdx]!;
    const newA = superNodeToNewId[prevIdx]!;
    const targetA = nextNodes[newA]!;

    for (const [prevNeighborIdx, weight] of prev.neighbors.entries()) {
      const newB = superNodeToNewId[prevNeighborIdx]!;
      if (newA === newB) {
        continue;
      }
      targetA.neighbors.set(newB, (targetA.neighbors.get(newB) ?? 0) + weight);
    }
  }

  return nextNodes;
}

function partitionLargeComponent(
  componentIds: readonly string[],
  undirectedWeights: ReadonlyMap<string, Map<string, number>>,
  degreeMap: ReadonlyMap<string, number>,
): string[][] {
  const sortedIds = [...componentIds].sort(compareStringsAsc);
  const n = sortedIds.length;
  const idToIndex = new Map<string, number>();
  sortedIds.forEach((id, idx) => idToIndex.set(id, idx));

  const targetClusters = Math.max(2, Math.round(n / TARGET_COMMUNITY_SIZE));
  const idealSize = n / targetClusters;
  const maxClusterSize =
    n <= 35 ? Math.max(10, Math.ceil(n / 2) + 1) : MAX_COMMUNITY_SIZE;
  const minClusterSize = Math.max(4, Math.min(10, Math.floor(idealSize * 0.65)));

  let totalVolume = 0;
  let currentNodes: SuperNode[] = sortedIds.map((id, idx) => {
    const neighbors = new Map<number, number>();
    let volume = 0;
    const rawNeighbors = undirectedWeights.get(id);
    if (rawNeighbors) {
      for (const [neighborId, weight] of rawNeighbors.entries()) {
        const neighborIdx = idToIndex.get(neighborId);
        if (neighborIdx !== undefined && neighborIdx !== idx) {
          neighbors.set(neighborIdx, weight);
          volume += weight;
        }
      }
    }
    totalVolume += volume;
    return {
      id: idx,
      members: [idx],
      size: 1,
      volume,
      canonicalKey: id,
      neighbors,
    };
  });

  // Multi-level size-bounded deterministic Louvain coarsening.
  for (let level = 0; level < MAX_LOUVAIN_LEVELS; level += 1) {
    const { communities, movedAny } = runLouvainLevel(currentNodes, totalVolume, maxClusterSize);
    if (!movedAny) {
      break;
    }
    currentNodes = coarsenSuperNodes(currentNodes, communities, sortedIds);
    if (currentNodes.length <= targetClusters) {
      break;
    }
  }

  // Consolidate any undersized fragments cleanly without exceeding maxClusterSize.
  let mergedFragment = true;
  while (mergedFragment && currentNodes.length > 2) {
    mergedFragment = false;

    const orderedBySize = currentNodes
      .map((node, idx) => ({ node, idx }))
      .sort((a, b) => {
        if (a.node.size !== b.node.size) {
          return a.node.size - b.node.size;
        }
        return compareStringsAsc(a.node.canonicalKey, b.node.canonicalKey);
      });

    for (const { node: small, idx: smallIdx } of orderedBySize) {
      if (small.size >= minClusterSize) {
        break;
      }

      // First try direct neighbors with capacity available.
      let bestTargetIdx = -1;
      let bestAffinity = -1;
      let bestTargetSize = Number.POSITIVE_INFINITY;
      let bestTargetKey = '';

      for (const [neighborIdx, weight] of small.neighbors.entries()) {
        const candidate = currentNodes[neighborIdx]!;
        if (small.size + candidate.size > maxClusterSize) {
          continue;
        }

        const affinity = weight / Math.sqrt(candidate.size);
        if (
          affinity > bestAffinity + MODULARITY_EPSILON ||
          (Math.abs(affinity - bestAffinity) <= MODULARITY_EPSILON &&
            (candidate.size < bestTargetSize ||
              (candidate.size === bestTargetSize && candidate.canonicalKey < bestTargetKey)))
        ) {
          bestTargetIdx = neighborIdx;
          bestAffinity = affinity;
          bestTargetSize = candidate.size;
          bestTargetKey = candidate.canonicalKey;
        }
      }

      // Second fallback (handles star-graph overflow leaves sharing the same saturated hub):
      // merge two undersized clusters that share common neighbor communities.
      if (bestTargetIdx === -1) {
        let bestShared = 0;
        for (let otherIdx = 0; otherIdx < currentNodes.length; otherIdx += 1) {
          if (otherIdx === smallIdx) {
            continue;
          }
          const candidate = currentNodes[otherIdx]!;
          if (small.size + candidate.size > maxClusterSize) {
            continue;
          }

          let sharedNeighbors = 0;
          for (const nIdx of small.neighbors.keys()) {
            if (candidate.neighbors.has(nIdx)) {
              sharedNeighbors += 1;
            }
          }

          if (
            sharedNeighbors > bestShared ||
            (sharedNeighbors === bestShared &&
              sharedNeighbors > 0 &&
              (candidate.size < bestTargetSize ||
                (candidate.size === bestTargetSize && candidate.canonicalKey < bestTargetKey)))
          ) {
            bestShared = sharedNeighbors;
            bestTargetIdx = otherIdx;
            bestTargetSize = candidate.size;
            bestTargetKey = candidate.canonicalKey;
          }
        }
      }

      if (bestTargetIdx !== -1) {
        const groups: number[][] = [];
        for (let idx = 0; idx < currentNodes.length; idx += 1) {
          if (idx === smallIdx) {
            continue;
          }
          if (idx === bestTargetIdx) {
            groups.push([bestTargetIdx, smallIdx]);
          } else {
            groups.push([idx]);
          }
        }
        currentNodes = coarsenSuperNodes(currentNodes, groups, sortedIds);
        mergedFragment = true;
        break;
      }
    }
  }

  // Convert back to object ID lists sorted by degree desc, then ID asc.
  return currentNodes.map((cluster) => {
    const ids = cluster.members.map((memberIdx) => sortedIds[memberIdx]!);
    ids.sort((a, b) => compareByDegreeDescThenIdAsc(a, b, degreeMap));
    return ids;
  });
}

function buildRawClusters(
  schema: DatabaseSchema,
  objectById: ReadonlyMap<string, SchemaObject>,
  adjacencyMap: ReadonlyMap<string, Set<string>>,
  undirectedWeights: ReadonlyMap<string, Map<string, number>>,
  degreeMap: ReadonlyMap<string, number>,
): RawCluster[] {
  if (schema.objects.length === 0) {
    return [];
  }

  const distinctSchemas = new Set(schema.objects.map((obj) => obj.schema));

  // Multi-schema databases group cleanly by schema name.
  if (distinctSchemas.size > 1) {
    const bySchema = new Map<string, string[]>();
    for (const obj of schema.objects) {
      let bucket = bySchema.get(obj.schema);
      if (!bucket) {
        bucket = [];
        bySchema.set(obj.schema, bucket);
      }
      bucket.push(obj.id);
    }

    const clusters: RawCluster[] = [];
    const sortedSchemaNames = Array.from(bySchema.keys()).sort(compareStringsAsc);
    for (const schemaName of sortedSchemaNames) {
      const ids = bySchema.get(schemaName)!;
      ids.sort((a, b) => compareByDegreeDescThenIdAsc(a, b, degreeMap));
      const hubObjectId = ids[0]!;
      const label = schemaName || 'default';
      clusters.push({
        id: `cluster::schema::${label}`,
        label,
        kind: 'schema',
        objectIds: ids,
        hubObjectId,
      });
    }
    return clusters;
  }

  // Single-schema database: separate 0-degree views, 0-degree tables, and connected components.
  const zeroDegreeViewIds: string[] = [];
  const zeroDegreeTableIds: string[] = [];
  const connectedIds: string[] = [];

  for (const obj of schema.objects) {
    const degree = degreeMap.get(obj.id) ?? 0;
    if (degree === 0) {
      if (obj.kind === 'view') {
        zeroDegreeViewIds.push(obj.id);
      } else {
        zeroDegreeTableIds.push(obj.id);
      }
    } else {
      connectedIds.push(obj.id);
    }
  }

  const clusters: RawCluster[] = [];

  if (connectedIds.length > 0) {
    const components = findConnectedComponents(connectedIds, adjacencyMap);
    for (const component of components) {
      const partitions =
        component.length <= CONSTELLATION_MAX_SINGLE_COMPONENT_SIZE
          ? [[...component].sort((a, b) => compareByDegreeDescThenIdAsc(a, b, degreeMap))]
          : partitionLargeComponent(component, undirectedWeights, degreeMap);

      for (const memberIds of partitions) {
        const hubObjectId = memberIds[0]!;
        const hubObj = objectById.get(hubObjectId)!;
        clusters.push({
          id: `cluster::core::${hubObjectId}`,
          label: `Núcleo: ${hubObj.name}`,
          kind: 'core',
          objectIds: memberIds,
          hubObjectId,
        });
      }
    }
  }

  if (zeroDegreeTableIds.length > 0) {
    zeroDegreeTableIds.sort(compareStringsAsc);
    clusters.push({
      id: 'cluster::isolated',
      label: 'Sin relaciones',
      kind: 'isolated',
      objectIds: zeroDegreeTableIds,
      hubObjectId: zeroDegreeTableIds[0]!,
    });
  }

  if (zeroDegreeViewIds.length > 0) {
    zeroDegreeViewIds.sort(compareStringsAsc);
    clusters.push({
      id: 'cluster::views',
      label: 'Vistas',
      kind: 'views',
      objectIds: zeroDegreeViewIds,
      hubObjectId: zeroDegreeViewIds[0]!,
    });
  }

  return clusters;
}

function orderFirstOrbitByAdjacency(
  orbitIds: readonly string[],
  intraAdjacency: ReadonlyMap<string, Set<string>>,
  degreeMap: ReadonlyMap<string, number>,
): string[] {
  if (orbitIds.length <= 2) {
    return [...orbitIds];
  }

  const remaining = new Set(orbitIds);
  const sortedStart = [...orbitIds].sort((a, b) => compareByDegreeDescThenIdAsc(a, b, degreeMap));
  const ordered: string[] = [];

  let current = sortedStart[0]!;
  ordered.push(current);
  remaining.delete(current);

  while (remaining.size > 0) {
    const currentNeighbors = intraAdjacency.get(current);
    let nextId: string | null = null;

    if (currentNeighbors) {
      const adjacentCandidates: string[] = [];
      for (const candidate of currentNeighbors) {
        if (remaining.has(candidate)) {
          adjacentCandidates.push(candidate);
        }
      }
      if (adjacentCandidates.length > 0) {
        adjacentCandidates.sort((a, b) => compareByDegreeDescThenIdAsc(a, b, degreeMap));
        nextId = adjacentCandidates[0]!;
      }
    }

    if (nextId === null) {
      const fallback = Array.from(remaining).sort((a, b) =>
        compareByDegreeDescThenIdAsc(a, b, degreeMap),
      );
      nextId = fallback[0]!;
    }

    ordered.push(nextId);
    remaining.delete(nextId);
    current = nextId;
  }

  return ordered;
}

function resolveIntraClusterCollisions(
  orderedIds: readonly string[],
  coords: Map<string, LocalPoint>,
  metricsById: ReadonlyMap<string, ObjectMetrics>,
): void {
  const count = orderedIds.length;
  if (count <= 1) {
    return;
  }

  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  const radii = new Float64Array(count);

  for (let i = 0; i < count; i += 1) {
    const id = orderedIds[i]!;
    const pt = coords.get(id)!;
    xs[i] = pt.cx;
    ys[i] = pt.cy;
    radii[i] = metricsById.get(id)!.radius;
  }

  const targetGap = CONSTELLATION_NODE_GAP + COLLISION_SAFETY_MARGIN;

  for (let pass = 0; pass < MAX_NODE_COLLISION_PASSES; pass += 1) {
    let anyCollision = false;

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = xs[j]! - xs[i]!;
        const dy = ys[j]! - ys[i]!;
        const dist = Math.hypot(dx, dy);
        const minDist = radii[i]! + radii[j]! + targetGap;

        if (dist < minDist) {
          anyCollision = true;
          let ux: number;
          let uy: number;
          if (dist > 1e-6) {
            ux = dx / dist;
            uy = dy / dist;
          } else {
            const fallbackAngle = (i * 1.37 + j * GOLDEN_ANGLE) % (Math.PI * 2);
            ux = Math.cos(fallbackAngle);
            uy = Math.sin(fallbackAngle);
          }

          const overlap = minDist - dist;
          if (i === 0) {
            // Keep the cluster hub anchored at local (0, 0).
            xs[j] = xs[j]! + ux * overlap;
            ys[j] = ys[j]! + uy * overlap;
          } else {
            const half = overlap * 0.5;
            xs[i] = xs[i]! - ux * half;
            ys[i] = ys[i]! - uy * half;
            xs[j] = xs[j]! + ux * half;
            ys[j] = ys[j]! + uy * half;
          }
        }
      }
    }

    if (!anyCollision) {
      break;
    }
  }

  // Round to clean integer coordinates, then do a strict integer guarantee pass.
  for (let i = 0; i < count; i += 1) {
    xs[i] = i === 0 ? 0 : Math.round(xs[i]!);
    ys[i] = i === 0 ? 0 : Math.round(ys[i]!);
  }

  for (let pass = 0; pass < 32; pass += 1) {
    let anyStrictCollision = false;
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = xs[j]! - xs[i]!;
        const dy = ys[j]! - ys[i]!;
        const dist = Math.hypot(dx, dy);
        const strictMin = radii[i]! + radii[j]! + CONSTELLATION_NODE_GAP;
        if (dist < strictMin) {
          anyStrictCollision = true;
          const angle =
            dist > 1e-6 ? Math.atan2(dy, dx) : (i * 1.37 + j * GOLDEN_ANGLE) % (Math.PI * 2);
          const push = Math.ceil(strictMin - dist) + 1;
          xs[j] = xs[j]! + Math.round(Math.cos(angle) * push);
          ys[j] = ys[j]! + Math.round(Math.sin(angle) * push);
        }
      }
    }
    if (!anyStrictCollision) {
      break;
    }
  }

  for (let i = 0; i < count; i += 1) {
    coords.set(orderedIds[i]!, { cx: xs[i]!, cy: ys[i]! });
  }
}

function layoutClusterNodes(
  raw: RawCluster,
  adjacencyMap: ReadonlyMap<string, Set<string>>,
  metricsById: ReadonlyMap<string, ObjectMetrics>,
  degreeMap: ReadonlyMap<string, number>,
): PositionedCluster {
  const memberSet = new Set(raw.objectIds);
  const localPositions = new Map<string, LocalPoint>();

  // Intra-cluster adjacency subgraph.
  const intraAdjacency = new Map<string, Set<string>>();
  for (const id of raw.objectIds) {
    const intraNeighbors = new Set<string>();
    const allNeighbors = adjacencyMap.get(id);
    if (allNeighbors) {
      for (const n of allNeighbors) {
        if (memberSet.has(n)) {
          intraNeighbors.add(n);
        }
      }
    }
    intraAdjacency.set(id, intraNeighbors);
  }

  const hubId = raw.hubObjectId;
  const hubMetrics = metricsById.get(hubId)!;
  localPositions.set(hubId, { cx: 0, cy: 0 });

  const remainingIds = raw.objectIds.filter((id) => id !== hubId);

  if (remainingIds.length > 0) {
    // Shortest path distance from cluster hub within this cluster.
    const distFromHub = new Map<string, number>();
    distFromHub.set(hubId, 0);
    const bfsQueue: string[] = [hubId];
    let head = 0;
    let maxReachableDist = 0;

    while (head < bfsQueue.length) {
      const current = bfsQueue[head]!;
      head += 1;
      const currentDist = distFromHub.get(current)!;
      const neighbors = Array.from(intraAdjacency.get(current) ?? []).sort((a, b) =>
        compareByDegreeDescThenIdAsc(a, b, degreeMap),
      );
      for (const next of neighbors) {
        if (!distFromHub.has(next)) {
          const nextDist = currentDist + 1;
          distFromHub.set(next, nextDist);
          if (nextDist > maxReachableDist) {
            maxReachableDist = nextDist;
          }
          bfsQueue.push(next);
        }
      }
    }

    const unreachableDist = maxReachableDist + 1;
    const sortedRemaining = [...remainingIds].sort((a, b) => {
      const distA = distFromHub.get(a) ?? unreachableDist;
      const distB = distFromHub.get(b) ?? unreachableDist;
      if (distA !== distB) {
        return distA - distB;
      }
      return compareByDegreeDescThenIdAsc(a, b, degreeMap);
    });

    // Partition remaining nodes into concentric orbits with natural ring capacities.
    const orbits: string[][] = [];
    let cursor = 0;
    let orbitNumber = 1;
    while (cursor < sortedRemaining.length) {
      const capacity = Math.max(6, orbitNumber * 6);
      orbits.push(sortedRemaining.slice(cursor, cursor + capacity));
      cursor += capacity;
      orbitNumber += 1;
    }

    const placedAngles = new Map<string, number>();
    let prevOuterRadius = hubMetrics.radius;

    orbits.forEach((orbitIds, orbitIdx) => {
      let orderedOrbit: string[];

      if (orbitIdx === 0) {
        orderedOrbit = orderFirstOrbitByAdjacency(orbitIds, intraAdjacency, degreeMap);
      } else {
        // Order nodes in outer orbits by angular barycenter of their already-placed neighbors.
        const withAngles = orbitIds.map((id, idx) => {
          const neighbors = intraAdjacency.get(id);
          let sinSum = 0;
          let cosSum = 0;
          let countPlaced = 0;

          if (neighbors) {
            for (const neighbor of neighbors) {
              const neighborAngle = placedAngles.get(neighbor);
              if (neighborAngle !== undefined) {
                sinSum += Math.sin(neighborAngle);
                cosSum += Math.cos(neighborAngle);
                countPlaced += 1;
              }
            }
          }

          const angle =
            countPlaced > 0
              ? Math.atan2(sinSum / countPlaced, cosSum / countPlaced)
              : -Math.PI / 2 + (idx * 2 * Math.PI) / orbitIds.length;

          return { id, angle };
        });

        withAngles.sort((a, b) => {
          if (Math.abs(a.angle - b.angle) > 1e-6) {
            return a.angle - b.angle;
          }
          return compareByDegreeDescThenIdAsc(a.id, b.id, degreeMap);
        });
        orderedOrbit = withAngles.map((entry) => entry.id);
      }

      const countInOrbit = orderedOrbit.length;
      const orbitRadii = orderedOrbit.map((id) => metricsById.get(id)!.radius);
      const maxNodeRadiusInOrbit = orbitRadii.reduce((acc, r) => Math.max(acc, r), 0);

      const minRadialRadius =
        prevOuterRadius + CONSTELLATION_NODE_GAP + COLLISION_SAFETY_MARGIN + maxNodeRadiusInOrbit;

      let minCircumRadius = 0;
      if (countInOrbit === 2) {
        const pairNeed =
          orbitRadii[0]! + orbitRadii[1]! + CONSTELLATION_NODE_GAP + COLLISION_SAFETY_MARGIN;
        minCircumRadius = pairNeed / 2;
      } else if (countInOrbit >= 3) {
        let maxPairNeed = 0;
        let totalArcNeed = 0;
        for (let i = 0; i < countInOrbit; i += 1) {
          const rCur = orbitRadii[i]!;
          const rNext = orbitRadii[(i + 1) % countInOrbit]!;
          const pairNeed = rCur + rNext + CONSTELLATION_NODE_GAP + COLLISION_SAFETY_MARGIN;
          if (pairNeed > maxPairNeed) {
            maxPairNeed = pairNeed;
          }
          totalArcNeed += 2 * rCur + CONSTELLATION_NODE_GAP + COLLISION_SAFETY_MARGIN;
        }
        const chordRadius = maxPairNeed / (2 * Math.sin(Math.PI / countInOrbit));
        const arcRadius = totalArcNeed / (2 * Math.PI);
        minCircumRadius = Math.max(chordRadius, arcRadius);
      }

      const orbitRadius = Math.max(minRadialRadius, minCircumRadius);
      const phaseOffset = -Math.PI / 2 + (orbitIdx % 2 === 1 ? Math.PI / countInOrbit : 0);

      for (let i = 0; i < countInOrbit; i += 1) {
        const id = orderedOrbit[i]!;
        const theta = phaseOffset + (2 * Math.PI * i) / countInOrbit;
        placedAngles.set(id, theta);
        localPositions.set(id, {
          cx: orbitRadius * Math.cos(theta),
          cy: orbitRadius * Math.sin(theta),
        });
      }

      prevOuterRadius = orbitRadius + maxNodeRadiusInOrbit;
    });

    resolveIntraClusterCollisions([hubId, ...sortedRemaining], localPositions, metricsById);
  }

  let maxDistFromCenter = 0;
  let maxNodeRadius = 0;
  let totalDegree = 0;
  let maxDegree = 0;

  for (const id of raw.objectIds) {
    const pt = localPositions.get(id)!;
    const metrics = metricsById.get(id)!;
    const dist = Math.hypot(pt.cx, pt.cy);
    if (dist > maxDistFromCenter) {
      maxDistFromCenter = dist;
    }
    if (metrics.radius > maxNodeRadius) {
      maxNodeRadius = metrics.radius;
    }
    totalDegree += metrics.degree;
    if (metrics.degree > maxDegree) {
      maxDegree = metrics.degree;
    }
  }

  const haloRadius = Math.ceil(maxDistFromCenter + maxNodeRadius + CONSTELLATION_HALO_PADDING);

  return {
    raw,
    localPositions,
    radius: haloRadius,
    totalDegree,
    maxDegree,
  };
}

function getClusterPriorityTier(kind: ConstellationClusterKind): number {
  if (kind === 'core' || kind === 'schema') {
    return 0;
  }
  if (kind === 'isolated') {
    return 1;
  }
  return 2;
}

function computeClusterConnectivity(
  clusters: readonly PositionedCluster[],
  undirectedWeights: ReadonlyMap<string, Map<string, number>>,
): Map<string, Map<string, number>> {
  const clusterOfObject = new Map<string, string>();
  const connectivity = new Map<string, Map<string, number>>();

  for (const cluster of clusters) {
    connectivity.set(cluster.raw.id, new Map<string, number>());
    for (const objectId of cluster.raw.objectIds) {
      clusterOfObject.set(objectId, cluster.raw.id);
    }
  }

  for (const [sourceId, neighbors] of undirectedWeights.entries()) {
    const clusterA = clusterOfObject.get(sourceId);
    if (!clusterA) {
      continue;
    }
    for (const [targetId, weight] of neighbors.entries()) {
      if (sourceId >= targetId) {
        continue;
      }
      const clusterB = clusterOfObject.get(targetId);
      if (!clusterB || clusterA === clusterB) {
        continue;
      }
      const mapA = connectivity.get(clusterA)!;
      const mapB = connectivity.get(clusterB)!;
      mapA.set(clusterB, (mapA.get(clusterB) ?? 0) + weight);
      mapB.set(clusterA, (mapB.get(clusterA) ?? 0) + weight);
    }
  }

  return connectivity;
}

function orderClustersForPacking(
  clusters: readonly PositionedCluster[],
  clusterConnectivity: ReadonlyMap<string, Map<string, number>>,
): PositionedCluster[] {
  if (clusters.length <= 1) {
    return [...clusters];
  }

  const compareBase = (a: PositionedCluster, b: PositionedCluster): number => {
    const tierDiff = getClusterPriorityTier(a.raw.kind) - getClusterPriorityTier(b.raw.kind);
    if (tierDiff !== 0) {
      return tierDiff;
    }
    if (b.totalDegree !== a.totalDegree) {
      return b.totalDegree - a.totalDegree;
    }
    if (b.maxDegree !== a.maxDegree) {
      return b.maxDegree - a.maxDegree;
    }
    if (b.raw.objectIds.length !== a.raw.objectIds.length) {
      return b.raw.objectIds.length - a.raw.objectIds.length;
    }
    return compareStringsAsc(a.raw.id, b.raw.id);
  };

  const tier0 = clusters.filter((c) => getClusterPriorityTier(c.raw.kind) === 0).sort(compareBase);
  const outer = clusters.filter((c) => getClusterPriorityTier(c.raw.kind) > 0).sort(compareBase);

  if (tier0.length <= 2) {
    return [...tier0, ...outer];
  }

  // Keep highest-connectivity cluster at center (index 0), then chain satellites by connectivity
  // so adjacent satellite segments sit next to each other around the core.
  const orderedTier0: PositionedCluster[] = [tier0[0]!];
  const remaining = new Map<string, PositionedCluster>();
  for (let i = 1; i < tier0.length; i += 1) {
    remaining.set(tier0[i]!.raw.id, tier0[i]!);
  }

  let prevSatelliteId: string | null = null;
  while (remaining.size > 0) {
    let chosen: PositionedCluster | null = null;

    if (prevSatelliteId !== null) {
      const prevLinks = clusterConnectivity.get(prevSatelliteId);
      if (prevLinks) {
        let bestWeight = 0;
        for (const candidate of remaining.values()) {
          const w = prevLinks.get(candidate.raw.id) ?? 0;
          if (w > bestWeight || (w === bestWeight && w > 0 && chosen && compareBase(candidate, chosen) < 0)) {
            bestWeight = w;
            chosen = candidate;
          }
        }
      }
    }

    if (chosen === null) {
      const sortedRest = Array.from(remaining.values()).sort(compareBase);
      chosen = sortedRest[0]!;
    }

    orderedTier0.push(chosen);
    remaining.delete(chosen.raw.id);
    prevSatelliteId = chosen.raw.id;
  }

  return [...orderedTier0, ...outer];
}

function isHaloPositionFree(
  cx: number,
  cy: number,
  radius: number,
  placed: readonly { cx: number; cy: number; radius: number }[],
  minGap: number,
): boolean {
  for (let i = 0; i < placed.length; i += 1) {
    const other = placed[i]!;
    const minDist = radius + other.radius + minGap;
    const dx = cx - other.cx;
    const dy = cy - other.cy;
    if (dx * dx + dy * dy < minDist * minDist) {
      return false;
    }
  }
  return true;
}

function computeCircleTangentPoints(
  a: { cx: number; cy: number; radius: number },
  b: { cx: number; cy: number; radius: number },
  r: number,
  gap: number,
): LocalPoint[] {
  const ra = a.radius + r + gap;
  const rb = b.radius + r + gap;
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const d = Math.hypot(dx, dy);

  if (d < 1e-6 || d > ra + rb || d < Math.abs(ra - rb)) {
    return [];
  }

  const distAlong = (ra * ra - rb * rb + d * d) / (2 * d);
  const hSq = ra * ra - distAlong * distAlong;
  if (hSq < 0) {
    return [];
  }

  const h = Math.sqrt(hSq);
  const midX = a.cx + (distAlong * dx) / d;
  const midY = a.cy + (distAlong * dy) / d;
  const rx = (-dy * h) / d;
  const ry = (dx * h) / d;

  if (h < 1e-6) {
    return [{ cx: midX, cy: midY }];
  }

  return [
    { cx: midX + rx, cy: midY + ry },
    { cx: midX - rx, cy: midY - ry },
  ];
}

function packClusterHalos(
  clusters: readonly PositionedCluster[],
  clusterConnectivity: ReadonlyMap<string, Map<string, number>>,
): Map<string, LocalPoint> {
  const positions = new Map<string, LocalPoint>();
  if (clusters.length === 0) {
    return positions;
  }

  const ordered = orderClustersForPacking(clusters, clusterConnectivity);
  const placed: { id: string; cx: number; cy: number; radius: number }[] = [];
  const placedById = new Map<string, { cx: number; cy: number; radius: number }>();

  const targetGap = CONSTELLATION_HALO_GAP + COLLISION_SAFETY_MARGIN;
  const first = ordered[0]!;
  placed.push({ id: first.raw.id, cx: 0, cy: 0, radius: first.radius });
  placedById.set(first.raw.id, placed[0]!);

  for (let i = 1; i < ordered.length; i += 1) {
    const current = ordered[i]!;
    const r = current.radius;
    const links = clusterConnectivity.get(current.raw.id);

    // Collect already-placed connected neighbors to pull related clusters close together.
    const linkedPlaced: { cx: number; cy: number; weight: number }[] = [];
    if (links) {
      for (const [neighborClusterId, weight] of links.entries()) {
        const placedNeighbor = placedById.get(neighborClusterId);
        if (placedNeighbor) {
          linkedPlaced.push({ cx: placedNeighbor.cx, cy: placedNeighbor.cy, weight });
        }
      }
    }

    const candidates: LocalPoint[] = [];
    const baseAngle = -Math.PI / 2 + i * GOLDEN_ANGLE;

    // 1) Ring of tangent candidates around already-placed halos (capped for very high cluster counts).
    const maxAnchorCount = placed.length > 60 ? 24 : placed.length;
    const anchorStep = placed.length > maxAnchorCount ? Math.floor(placed.length / maxAnchorCount) : 1;

    for (let aIdx = 0; aIdx < placed.length; aIdx += anchorStep) {
      const anchor = placed[aIdx]!;
      const tangentDist = anchor.radius + r + targetGap;
      const sampleCount = placed.length <= 20 ? 16 : 8;
      for (let s = 0; s < sampleCount; s += 1) {
        const angle = baseAngle + (2 * Math.PI * s) / sampleCount;
        candidates.push({
          cx: anchor.cx + Math.cos(angle) * tangentDist,
          cy: anchor.cy + Math.sin(angle) * tangentDist,
        });
      }
    }

    // 2) Exact two-circle tangent intersection points for tight organic packing.
    if (placed.length <= 60) {
      for (let aIdx = 0; aIdx < placed.length; aIdx += 1) {
        const a = placed[aIdx]!;
        for (let bIdx = aIdx + 1; bIdx < placed.length; bIdx += 1) {
          const b = placed[bIdx]!;
          const tangents = computeCircleTangentPoints(a, b, r, targetGap);
          for (const pt of tangents) {
            candidates.push(pt);
          }
        }
      }
    }

    let bestCandidate: LocalPoint | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of candidates) {
      if (!isHaloPositionFree(candidate.cx, candidate.cy, r, placed, targetGap)) {
        continue;
      }

      const distToOrigin = Math.hypot(candidate.cx, candidate.cy);
      let attractionPenalty = 0;
      if (linkedPlaced.length > 0) {
        let weightedDistSum = 0;
        let totalWeight = 0;
        for (const neighbor of linkedPlaced) {
          weightedDistSum += Math.hypot(candidate.cx - neighbor.cx, candidate.cy - neighbor.cy) * neighbor.weight;
          totalWeight += neighbor.weight;
        }
        attractionPenalty = (weightedDistSum / totalWeight) * 0.45;
      }

      const score = distToOrigin + attractionPenalty;
      if (
        score < bestScore - 1e-6 ||
        (Math.abs(score - bestScore) <= 1e-6 &&
          bestCandidate !== null &&
          (candidate.cy < bestCandidate.cy ||
            (candidate.cy === bestCandidate.cy && candidate.cx < bestCandidate.cx)))
      ) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }

    // Deterministic spiral fallback (guarantees placement in any degenerate configuration).
    if (bestCandidate === null) {
      let step = 1;
      while (bestCandidate === null) {
        const spiralRadius = first.radius + r + targetGap + step * 24;
        const spiralAngle = baseAngle + step * 0.45;
        const cx = Math.cos(spiralAngle) * spiralRadius;
        const cy = Math.sin(spiralAngle) * spiralRadius;
        if (isHaloPositionFree(cx, cy, r, placed, targetGap)) {
          bestCandidate = { cx, cy };
        }
        step += 1;
      }
    }

    const entry = {
      id: current.raw.id,
      cx: Math.round(bestCandidate.cx),
      cy: Math.round(bestCandidate.cy),
      radius: r,
    };
    placed.push(entry);
    placedById.set(current.raw.id, entry);
  }

  // Final strict integer collision verification guard for halos.
  for (let pass = 0; pass < MAX_HALO_COLLISION_PASSES; pass += 1) {
    let anyCollision = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!;
        const b = placed[j]!;
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;
        const dist = Math.hypot(dx, dy);
        const strictMin = a.radius + b.radius + CONSTELLATION_HALO_GAP;
        if (dist < strictMin) {
          anyCollision = true;
          const angle =
            dist > 1e-6 ? Math.atan2(dy, dx) : (i * 1.37 + j * GOLDEN_ANGLE) % (Math.PI * 2);
          const push = Math.ceil(strictMin - dist) + 1;
          b.cx += Math.round(Math.cos(angle) * push);
          b.cy += Math.round(Math.sin(angle) * push);
        }
      }
    }
    if (!anyCollision) {
      break;
    }
  }

  for (const entry of placed) {
    positions.set(entry.id, { cx: entry.cx, cy: entry.cy });
  }

  return positions;
}

export function buildConstellationLayout(schema: DatabaseSchema): ConstellationLayoutResult {
  const objectById = new Map<string, SchemaObject>();
  const adjacencyMap = new Map<string, Set<string>>();
  const connectedEdgeIdsByObject = new Map<string, Set<string>>();
  const inDegreeMap = new Map<string, number>();
  const outDegreeMap = new Map<string, number>();
  const degreeMap = new Map<string, number>();
  const undirectedWeights = new Map<string, Map<string, number>>();

  let tableCount = 0;
  let viewCount = 0;

  for (const obj of schema.objects) {
    objectById.set(obj.id, obj);
    adjacencyMap.set(obj.id, new Set());
    connectedEdgeIdsByObject.set(obj.id, new Set());
    inDegreeMap.set(obj.id, 0);
    outDegreeMap.set(obj.id, 0);
    degreeMap.set(obj.id, 0);
    undirectedWeights.set(obj.id, new Map());

    if (obj.kind === 'view') {
      viewCount += 1;
    } else {
      tableCount += 1;
    }
  }

  const distinctSchemas = new Set(schema.objects.map((obj) => obj.schema));
  const showSchemaPrefix =
    distinctSchemas.size > 1 ||
    (distinctSchemas.size === 1 && !distinctSchemas.has('main'));

  // Filter orphan FKs and consolidate parallel FKs per ordered (sourceObjectId, targetObjectId).
  const consolidatedFks = new Map<string, { source: string; target: string; relations: ForeignKeyRelation[] }>();
  let totalRelationCount = 0;

  for (const obj of schema.objects) {
    for (const fk of obj.foreignKeys) {
      if (!objectById.has(fk.sourceObjectId) || !objectById.has(fk.targetObjectId)) {
        continue;
      }

      totalRelationCount += 1;
      const isSelfLoop = fk.sourceObjectId === fk.targetObjectId;

      outDegreeMap.set(fk.sourceObjectId, (outDegreeMap.get(fk.sourceObjectId) ?? 0) + 1);
      inDegreeMap.set(fk.targetObjectId, (inDegreeMap.get(fk.targetObjectId) ?? 0) + 1);

      degreeMap.set(fk.sourceObjectId, (degreeMap.get(fk.sourceObjectId) ?? 0) + 1);
      if (!isSelfLoop) {
        degreeMap.set(fk.targetObjectId, (degreeMap.get(fk.targetObjectId) ?? 0) + 1);
        adjacencyMap.get(fk.sourceObjectId)?.add(fk.targetObjectId);
        adjacencyMap.get(fk.targetObjectId)?.add(fk.sourceObjectId);

        const wSource = undirectedWeights.get(fk.sourceObjectId)!;
        const wTarget = undirectedWeights.get(fk.targetObjectId)!;
        wSource.set(fk.targetObjectId, (wSource.get(fk.targetObjectId) ?? 0) + 1);
        wTarget.set(fk.sourceObjectId, (wTarget.get(fk.sourceObjectId) ?? 0) + 1);
      }

      const pairKey = `${fk.sourceObjectId}::${fk.targetObjectId}`;
      let group = consolidatedFks.get(pairKey);
      if (!group) {
        group = {
          source: fk.sourceObjectId,
          target: fk.targetObjectId,
          relations: [],
        };
        consolidatedFks.set(pairKey, group);
      }
      group.relations.push(fk);
    }
  }

  let maxDegree = 0;
  for (const degree of degreeMap.values()) {
    if (degree > maxDegree) {
      maxDegree = degree;
    }
  }

  const allObjectIds = schema.objects.map((obj) => obj.id);
  const hubObjectIds = computeHubIds(allObjectIds, degreeMap, maxDegree);

  const metricsById = new Map<string, ObjectMetrics>();
  for (const obj of schema.objects) {
    const inDegree = inDegreeMap.get(obj.id) ?? 0;
    const outDegree = outDegreeMap.get(obj.id) ?? 0;
    const degree = degreeMap.get(obj.id) ?? 0;
    const diameter = computeDiameter(degree, maxDegree);
    metricsById.set(obj.id, {
      inDegree,
      outDegree,
      degree,
      diameter,
      radius: diameter / 2,
      isHub: hubObjectIds.has(obj.id),
      keySummary: buildKeySummary(obj, degree),
    });
  }

  // Group into clusters, lay out nodes inside each cluster, then pack cluster halos.
  const rawClusters = buildRawClusters(
    schema,
    objectById,
    adjacencyMap,
    undirectedWeights,
    degreeMap,
  );
  const positionedClusters = rawClusters.map((raw) =>
    layoutClusterNodes(raw, adjacencyMap, metricsById, degreeMap),
  );
  const clusterConnectivity = computeClusterConnectivity(positionedClusters, undirectedWeights);
  const haloCenters = packClusterHalos(positionedClusters, clusterConnectivity);

  const clusters: ConstellationClusterHalo[] = [];
  const nodeById = new Map<string, ConstellationNodeModel>();
  const clusterIdByObject = new Map<string, string>();

  const orderedClusters = orderClustersForPacking(positionedClusters, clusterConnectivity);

  for (const cluster of orderedClusters) {
    const center = haloCenters.get(cluster.raw.id)!;
    clusters.push({
      id: cluster.raw.id,
      label: cluster.raw.label,
      kind: cluster.raw.kind,
      objectIds: cluster.raw.objectIds,
      hubObjectId: cluster.raw.hubObjectId,
      cx: center.cx,
      cy: center.cy,
      radius: cluster.radius,
    });

    for (const objectId of cluster.raw.objectIds) {
      clusterIdByObject.set(objectId, cluster.raw.id);
      const schemaObject = objectById.get(objectId)!;
      const metrics = metricsById.get(objectId)!;
      const local = cluster.localPositions.get(objectId)!;
      const cx = center.cx + local.cx;
      const cy = center.cy + local.cy;
      const x = cx - metrics.diameter / 2;
      const y = cy - metrics.diameter / 2;

      nodeById.set(objectId, {
        id: objectId,
        schemaObject,
        clusterId: cluster.raw.id,
        clusterLabel: cluster.raw.label,
        clusterKind: cluster.raw.kind,
        inDegree: metrics.inDegree,
        outDegree: metrics.outDegree,
        degree: metrics.degree,
        diameter: metrics.diameter,
        radius: metrics.radius,
        isHub: metrics.isHub,
        keySummary: metrics.keySummary,
        x,
        y,
        cx,
        cy,
      });
    }
  }

  // Deterministic node array ordered by degree desc, then ID asc.
  const nodes: ConstellationNodeModel[] = Array.from(nodeById.values()).sort((a, b) => {
    if (b.degree !== a.degree) {
      return b.degree - a.degree;
    }
    return compareStringsAsc(a.id, b.id);
  });

  // Build deterministic consolidated edge models.
  const edges: ConstellationEdgeModel[] = Array.from(consolidatedFks.values())
    .sort((a, b) => {
      const srcDiff = compareStringsAsc(a.source, b.source);
      if (srcDiff !== 0) {
        return srcDiff;
      }
      return compareStringsAsc(a.target, b.target);
    })
    .map((group) => {
      const sortedRelations = [...group.relations].sort((a, b) => {
        const nameDiff = compareStringsAsc(a.name, b.name);
        if (nameDiff !== 0) {
          return nameDiff;
        }
        return compareStringsAsc(a.sourceColumns.join(','), b.sourceColumns.join(','));
      });

      const edgeId = `constellation-edge::${group.source}::${group.target}`;
      connectedEdgeIdsByObject.get(group.source)?.add(edgeId);
      connectedEdgeIdsByObject.get(group.target)?.add(edgeId);

      const isSelfLoop = group.source === group.target;
      const isCrossCluster =
        !isSelfLoop && clusterIdByObject.get(group.source) !== clusterIdByObject.get(group.target);

      return {
        id: edgeId,
        source: group.source,
        target: group.target,
        relations: sortedRelations,
        relationCount: sortedRelations.length,
        isSelfLoop,
        isCrossCluster,
        labelText: formatConsolidatedEdgeLabel(sortedRelations),
      };
    });

  // Compute overall layout bounding box enclosing all halos.
  let bounds: ConstellationBounds;
  if (clusters.length === 0) {
    bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  } else {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const halo of clusters) {
      minX = Math.min(minX, halo.cx - halo.radius);
      minY = Math.min(minY, halo.cy - halo.radius);
      maxX = Math.max(maxX, halo.cx + halo.radius);
      maxY = Math.max(maxY, halo.cy + halo.radius);
    }

    bounds = {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  return {
    nodes,
    nodeById,
    edges,
    clusters,
    adjacencyMap,
    connectedEdgeIdsByObject,
    hubObjectIds,
    showSchemaPrefix,
    tableCount,
    viewCount,
    relationCount: totalRelationCount,
    bounds,
  };
}
