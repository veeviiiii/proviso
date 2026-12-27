// Test only: answers for Gemini, so the voice rules can be checked exactly and without using any quota.
// The test puts the wanted answer inside the fake recording, or after "=>" in a spoken instruction.
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url?.url ?? url).includes("generativelanguage")) return real(url, init);
  const parts = JSON.parse(init.body).contents[0].parts;
  const audio = parts.find((p) => p.inlineData)?.inlineData.data;
  const words = parts.map((p) => p.text ?? "").join("\n");
  const image = parts.some((p) => p.inlineData?.mimeType?.startsWith("image/"));
  const answer = image ? JSON.stringify({ verdict: process.env.FAKE_VERDICT ?? "unsure", reason: "Test answer.", missing: "" }) : audio ? Buffer.from(audio, "base64").subarray(44).toString().split("\0")[0] : /=>(.*)/.exec(words)[1];
  console.log("FAKE_GEMINI_SAW " + JSON.stringify(words));
  await new Promise((r) => setTimeout(r, 30));
  return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: answer }] }, finishReason: "STOP" }] });
};
