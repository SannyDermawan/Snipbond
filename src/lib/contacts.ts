import { kind, networkOf } from "./address";
import type { Entry } from "./history";
import { EVM, isRemote, type Remote } from "./networks";

/** `networks` is set for addresses that are the same on several networks: the ones this person uses. */
export type Contact = { name: string; address: string; networks?: Remote[] };

/** EVM addresses mean the same in capitals and small letters. */
export const sameAddress = (a: string, b: string) =>
  a.startsWith("0x") ? a.toLowerCase() === b.toLowerCase() : a === b;
/** In the order the app always lists them, each once. */
export const inOrder = (networks: readonly string[]) => EVM.filter((n) => networks.includes(n));

/** Reads saved contacts, also those from before a contact could have several networks. */
export function readContacts(saved: (Contact & { network?: string })[]): Contact[] {
  const out: Contact[] = [];
  for (const { name, address, networks, network } of saved) {
    const mine = kind(address) === "EVM" ? inOrder(networks ?? (network ? [network] : [])) : undefined;
    // The same person was saved once for each network. Now that is one contact.
    const twin = mine && out.find((c) => c.name === name && sameAddress(c.address, address));
    if (twin) twin.networks = inOrder([...twin.networks!, ...mine]);
    else out.push(mine ? { name, address, networks: mine } : { name, address });
  }
  return out;
}
/** Who this address belongs to. With two names for one address, the one saved for this network. */
export function findContact(contacts: Contact[], address: string, network = ""): Contact | undefined {
  const all = contacts.filter((c) => sameAddress(c.address, address));
  return all.find((c) => c.networks?.includes(network as Remote)) ?? all[0];
}
/** Saves someone. An address that was saved before is updated, never saved twice. */
export function putContact(contacts: Contact[], c: Contact, was?: Contact): Contact[] {
  const old = (x: Contact) => x === was || sameAddress(x.address, c.address);
  const at = contacts.findIndex(old);
  const rest = contacts.filter((x) => !old(x));
  return at < 0 ? [...rest, c] : [...rest.slice(0, at), c, ...rest.slice(at)];
}
/** The network to start on: where they were paid last, if they still use it, or else the first they use. */
export function startOn(c: Contact | undefined, history: Entry[], addressOf: (e: Entry) => string): Remote | "" {
  if (!c?.networks?.length) return "";
  const last = history.find(
    (e) => e.kind === "pay" && isRemote(e.network) && c.networks!.includes(e.network) && sameAddress(addressOf(e), c.address),
  );
  return (last?.network as Remote) ?? c.networks[0];
}
/** "Base", "Base and Polygon", "all 5 networks". */
export function networksText(c: Contact): string {
  const n = c.networks ?? [networkOf(c.address)];
  if (n.length === EVM.length) return `all ${n.length} networks`;
  return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n.at(-1) : (n[0] ?? "");
}
