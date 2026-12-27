import { listContacts, listDeals, listIncoming } from "./engine";
import { allKeys, currentPerson } from "./session";
import type { Contact, DealSummary, Incoming } from "./types";

export type AccountInfo = { me: { name: string; phone: string } | null; deals: DealSummary[]; incoming: Incoming[]; contacts: Contact[] };

/** Who is signed in, and everything their pages show. */
export async function accountInfo(): Promise<AccountInfo> {
  const person = await currentPerson();
  const keys = await allKeys();
  return {
    me: person && { name: person.name, phone: person.phone },
    deals: await listDeals(keys),
    incoming: person ? await listIncoming(person) : [],
    contacts: person ? await listContacts(keys, person) : [],
  };
}
