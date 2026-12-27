export function ChatCard({ title, chat, quotes }: { title: string; chat: string; quotes: string[] }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-3 space-y-1 rounded-2xl border border-line bg-surface p-5">
        {chat.split("\n").map((line, i) => {
          const used = quotes.some((q) => line.includes(q));
          return (
            <p key={i} className={used ? "border-l-2 border-held pl-3" : "pl-3.5 text-muted"}>
              {line}
            </p>
          );
        })}
      </div>
    </section>
  );
}
