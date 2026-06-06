export type FlatComment = {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  author: { id: string; displayName: string };
};

export type NestedComment = FlatComment & { replies: NestedComment[] };

export function nestComments(flat: FlatComment[]): NestedComment[] {
  const nodes = new Map<string, NestedComment>();
  for (const c of flat) {
    nodes.set(c.id, { ...c, replies: [] });
  }
  const roots: NestedComment[] = [];
  for (const c of flat) {
    const node = nodes.get(c.id)!;
    if (c.parentId && nodes.has(c.parentId)) {
      nodes.get(c.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
