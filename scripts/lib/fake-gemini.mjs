// Test only: answers for Gemini, so the voice rules can be checked exactly and without using any quota.
// The test puts the wanted answer inside the fake recording, or after "=>" in a spoken instruction.
// FAKE_TROUBLE lists what goes wrong, in order: "busy" is Google's own "high demand" answer, "hang" never answers.
const real = globalThis.fetch;
const trouble = (process.env.FAKE_TROUBLE ?? "").split(",").filter(Boolean);
globalThis.fetch = async (url, init) => {
  if (!String(url?.url ?? url).includes("generativelanguage")) return real(url, init);
  const wrong = trouble.shift();
  if (wrong === "busy") return Response.json({ error: { code: 503, message: "This model is currently experiencing high demand.", status: "UNAVAILABLE" } }, { status: 503 });
  if (wrong === "hang") return new Promise((_, no) => init.signal?.addEventListener("abort", () => no(init.signal.reason)));
  const parts = JSON.parse(init.body).contents[0].parts;
  const audio = parts.find((p) => p.inlineData)?.inlineData.data;
  const words = parts.map((p) => p.text ?? "").join("\n");
  const image = parts.some((p) => p.inlineData?.mimeType?.startsWith("image/"));
  const answer = image ? JSON.stringify({ verdict: process.env.FAKE_VERDICT ?? "unsure", reason: "Test answer.", missing: "" }) : audio ? Buffer.from(audio, "base64").subarray(44).toString().split("\0")[0] : /=>(.*)/.exec(words)[1];
  console.log("FAKE_GEMINI_SAW " + JSON.stringify(words));
  await new Promise((r) => setTimeout(r, 30));
  return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: answer }] }, finishReason: "STOP" }] });
};
