"use client";

import { useParams } from "next/navigation";
import { useDeal } from "../../DealProvider";

/** The part this page is about. */
export function usePart() {
  const { n } = useParams<{ n: string }>();
  const all = useDeal();
  const number = Number(n);
  return { ...all, number, part: all.deal.parts[number - 1], page: `/deal/${all.deal.id}/part/${number}` };
}
