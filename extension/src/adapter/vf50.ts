/** VF-50 semantics; runtime label/node IDs are deliberately separate. */
export const VF50 = [
  ["longmaytrai", 0, 5, false], ["longmayphai", 5, 5, false],
  ["songmui", 10, 4, false], ["mattrai", 14, 8, true],
  ["matphai", 22, 8, true], ["moingoai", 30, 12, true],
  ["moitrong", 42, 8, true],
] as const;

export interface LabelInfo {
  id: number; name: string; type: string;
  children: {id: number; name: string; type: string}[];
  nodes: {nodeId: string; labelId: number}[];
  edges: [string, string][];
}
export interface PointBinding {semanticId: number; labelId: number; parentLabelId: number; nodeId: string}
export interface SkeletonBinding {name: string; labelId: number; points: PointBinding[]; closed: boolean}
function assert(ok: unknown, reason: string): asserts ok { if (!ok) throw new Error(reason); }
const edgeKey = (a: number, b: number): string => [a,b].sort((x,y)=>x-y).join(":");

export function validateTaxonomy(labels: readonly LabelInfo[]): SkeletonBinding[] {
  assert(labels.length === 7, "Job cần đúng 7 skeleton VF-50");
  const runtimeIds = new Set<number>();
  const bindId = (id: number): void => {
    assert(Number.isSafeInteger(id) && id > 0 && !runtimeIds.has(id), "Runtime label ID thiếu hoặc trùng");
    runtimeIds.add(id);
  };
  return VF50.map(([name, start, count, closed]) => {
    const matches = labels.filter(l => l.name === name);
    assert(matches.length === 1, `Thiếu/trùng skeleton ${name}`);
    const label = matches[0]; bindId(label.id);
    assert(label.type === "skeleton" && label.children.length === count, `Sai loại/số point ${name}`);
    assert(label.nodes.length === count, `Sai SVG nodes ${name}`);
    const nodeIds = new Set(label.nodes.map(n => n.nodeId));
    assert(nodeIds.size === count && !nodeIds.has(""), `SVG node ID trùng ${name}`);
    const points = Array.from({length: count}, (_, i): PointBinding => {
      const semanticId = start+i;
      const children = label.children.filter(c => c.name === String(semanticId));
      assert(children.length === 1 && children[0].type === "points", `Sai Point ID ${semanticId}`);
      const child = children[0]; bindId(child.id);
      const nodes = label.nodes.filter(n => n.labelId === child.id);
      assert(nodes.length === 1, `SVG không map được Point ID ${semanticId}`);
      return {semanticId, labelId: child.id, parentLabelId: label.id, nodeId: nodes[0].nodeId};
    });
    const byNode = new Map(points.map(p => [p.nodeId, p.semanticId]));
    const actual = label.edges.map(([a,b]) => {
      assert(byNode.has(a) && byNode.has(b) && a !== b, `SVG edge không hợp lệ ${name}`);
      return edgeKey(byNode.get(a)!, byNode.get(b)!);
    });
    const expected = points.slice(0, closed ? count : count-1)
      .map((p,i) => edgeKey(p.semanticId, points[(i+1)%count].semanticId));
    assert(actual.length === expected.length && new Set(actual).size === actual.length &&
      expected.every(e => actual.includes(e)), `Sai topology ${name}`);
    return {name, labelId: label.id, points, closed};
  });
}
