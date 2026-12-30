export type Target = { kind: "entry" | "message"; id: string };
export type Content = Target & {
  body: string;
  name: string;
  created: string;
  place: string;
  strikes: number;
  depth: number;
  next: string;
};
export type Member = {
  id: string;
  alias: string;
  strikes: number;
  expelled: boolean;
  blocked_until: string | null;
};
export type Audit = {
  operation_id: string;
  admin_id: string;
  alias: string;
  target: number;
  reason: string;
  kind: string;
  created: string;
  total: number;
  strikes: number;
  penalty: string;
  scope: string;
  deleted_ids: number[];
};
export type Tab = "content" | "reports" | "members" | "audit";
export type Query = { view: Tab; q?: string; offset?: number };
export type List = { rows: (Content | Member | Audit)[]; more: boolean };
export type Tree = { rows: Content[]; version: string };
export type Decision = Target & {
  version: string;
  scope: "one" | "some" | "all";
  selected: string[];
  reason: string;
  serious: boolean;
};
