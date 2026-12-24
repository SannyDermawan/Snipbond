import { keyOf, USDC } from "./assets";
import { HorizonError, isNotFound, list, read } from "./horizon";

/** USDC kept on Stellar in someone's name until they collect it. */
export type Held = { id: string; amount: string; from: string; to: string };
type Row = {
  id: string;
  asset: string;
  amount: string;
  sponsor?: string;
  claimants: { destination: string }[];
};
type Op = { type: string; from?: string; source_account?: string; claimant?: string; transaction_hash: string } & Partial<Row>;
export const HELD_ID = /^[0-9a-f]{72}$/;

const parse = (r: Row): Held | null => {
  const from = r.sponsor ?? "";
  const to = r.claimants.map((c) => c.destination).find((d) => d !== from);
  return r.asset === keyOf(USDC) && to ? { id: r.id, amount: r.amount, from, to } : null;
};
export async function getHeld(id: string): Promise<Held | null> {
  try {
    return parse(await read<Row>(`/claimable_balances/${id}`));
  } catch (e) {
    if (isNotFound(e) || (e instanceof HorizonError && e.status === 400)) return null;
    throw e;
  }
}
/** Money from other people that is waiting for this account. */
export async function heldFor(address: string): Promise<Held[]> {
  const rows = await list<Row>(`/claimable_balances?claimant=${address}&asset=${keyOf(USDC)}&limit=20`);
  return rows.map(parse).filter((h) => h !== null && h.from !== address && h.to === address) as Held[];
}

/** What happened to it, also after it was collected and is gone from the list. */
export async function heldStory(id: string) {
  const ops = await list<Op>(`/claimable_balances/${id}/operations?limit=10&order=asc`);
  const made = ops.find((o) => o.type === "create_claimable_balance");
  const taken = ops.find((o) => o.type === "claim_claimable_balance");
  return {
    amount: made?.amount,
    asset: made?.asset,
    from: made?.source_account,
    takenBy: taken && (taken.claimant ?? taken.source_account),
    tx: taken?.transaction_hash,
  };
}
/** The payment's own record does not show the id, but its effects do. */
export async function heldIdOf(operation: string): Promise<string | undefined> {
  const rows = await list<{ type: string; balance_id?: string }>(`/operations/${operation}/effects?limit=20`);
  return rows.find((r) => r.type === "claimable_balance_created")?.balance_id;
}
