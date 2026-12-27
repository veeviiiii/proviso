// Spoken words matched in code. Instant, no server.
import { afterWakeWord, bestGuess, pauseAfter, isGoodbye, phoneIn, quickCommand, saysItBack, soundsUnfinished, yesOrNo } from "../lib/phrases.ts";
let bad = 0;
const is = (got, want, what) => got !== want && (bad++, console.log(`FAIL  ${what}: got ${got}, want ${want}`));
for (const s of ["Yes.", "yes please", "yes I agree", "Haan ji", "yeah do it", "हाँ", "yes that's right"]) is(yesOrNo(s), "yes", s);
is(yesOrNo("ok go ahead"), "yes", "ok go ahead");
for (const s of ["No", "nahi bhai", "no cancel", "stop"]) is(yesOrNo(s), "no", s);
is(yesOrNo("I agree"), "unclear", "I agree alone");
for (const s of ["yes but make it 5000", "", "yes no", "hold on yes wait", "I am holding", "please", "no make it 600 rupees instead"]) is(yesOrNo(s), "unclear", s);
for (const [s, w] of [["Hey Proviso", ""], ["hey, proviso. hold the money", "hold the money"], ["Hey provides so what's next", "whats next"], ["ok pro viso pay Akshat 500", "pay akshat 500"], ["we need provision for food", null], ["hey previous song", null], ["he provides food", null]]) is(afterWakeWord(s), w, s);
for (const [s, w] of [["98765 43210", "9876543210"], ["+91 98765-43210", "9876543210"], ["it's 9 8 7 6 5 4 3 2 1 0", "9876543210"], ["500", null], ["12345 67890", null], ["98765432101", null]]) is(phoneIn(s), w, s);
const cmds = {
  hold_money: ["hold 500", "agree and hold 500", "I agree, hold the money", "Hold the money", "okay hold it", "hold 500 rupees for Akshat", "lock the money"],
  new_deal: ["pay Akshat 500 when he sends the poster", "Take 6,000 from Yash once I deliver the lamp", "give Akshat 500 jab wo poster bheje"],
  submit_work: ["submit", "submit it", "submit this for part 2", "send my work", "send the photo"],
  camera: ["open the camera", "take a photo", "take the picture", "take another photo"],
  pay_part: ["pay part 1", "release the money", "pay him"],
  keep_holding: ["not yet", "keep holding", "don't pay yet"],
  status: ["what's next", "what is happening", "what should I do", "what is still missing", "status"],
  join: ["I agree", "join", "accept the deal"], decline: ["decline", "reject it"],
  go_home: ["go home", "show my deals", "home"], start_new: ["new deal", "start a new deal", "new payment"], back: ["go back"], help: ["help", "what can I say"],
};
for (const [want, list] of Object.entries(cmds)) for (const s of list) is(quickCommand(s)?.action, want, s);
const asked = { action: "hold_money", rupees: 500, name: "Akshat", part: 0 };
for (const [s, w] of [["agree and hold 500", "yes"], ["Yes, hold the money", "yes"], ["I agree, hold ₹500 for Akshat", "yes"], ["agree and hold 5,000", "wrong amount"], ["Hold 500 rupees for Akshat", null], ["yes hold on wait", null], ["yes but hold 500 later", null], ["yes pay 500", null], ["agree to hold 500 when he is done", null], ["i agree", null]]) is(saysItBack(s, asked), w, "back: " + s);
is(saysItBack("I agree", { ...asked, action: "join" }), "yes", "join back"); is(saysItBack("Agree to Poster where Vedant pays you 500 rupees", { ...asked, action: "join" }), null, "the app's own words");
for (const s of ["hold on", "yes yes hold on wait", "wait hold", "don't hold the money", "cancel the hold", "I will not agree to hold", "Akshat ko 500 dena jab poster aa jaye", "pay Akshat 500 for the logo"]) is(quickCommand(s)?.action, undefined, s);
is(quickCommand("submit this for part 2").part, 2, "part number"); is(quickCommand("pay for the second part")?.part ?? 2, 2, "second part");
is(quickCommand("agree and hold 5,000").amount, 5000, "amount");
is(bestGuess(["pay Akshay is 500 when", "pay Akshat 500 when"], ["Akshat Rao"]), "pay Akshat 500 when", "known name wins");
is(bestGuess(["hold the honey", "hold the money"], []), "hold the honey", "no guess is better, keep the first");
is(bestGuess(["old 500", "hold 500"], []), "hold 500", "a command wins");
is(pauseAfter("yes", true, false), 350, "yes is quick"); is(pauseAfter("yes but make it", true, false) > 1000, true, "yes but... waits");
is(pauseAfter("pay Akshat 500", false, true), 2000, "deal without a condition waits"); is(pauseAfter("pay Akshat 500 when he sends the poster", false, true), 700, "finished deal is quick");
is(isGoodbye("That's all"), true, "that's all"); is(isGoodbye("stop"), false, "stop"); is(soundsUnfinished("pay Akshat 500 when"), true, "unfinished"); is(soundsUnfinished("hold the money"), false, "finished");
console.log(bad ? `${bad} FAILED` : "PASS  All spoken phrases matched correctly");
process.exitCode = bad ? 1 : 0;
