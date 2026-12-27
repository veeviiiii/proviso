import { DealProvider } from "./DealProvider";

export default async function DealLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  return (
    <DealProvider key={id} id={id}>
      {children}
    </DealProvider>
  );
}
