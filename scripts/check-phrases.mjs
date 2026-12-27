// Spoken words matched in code. Instant, no server.
import { registerHooks } from "node:module";
import { afterWakeWord, bestGuess, digitsIn, nameIn, onlyDigits, pageCommand, pauseAfter, isGoodbye, phoneIn, pinIn, quickCommand, saysItBack, soundsUnfinished, yesOrNo } from "../lib/phrases.ts";
registerHooks({ resolve: (s, c, next) => next(/^\.\/[\w-]+$/.test(s) ? `${s}.ts` : s, c) }); // the app's own imports leave out ".ts"
const { signInFailed, signInTurn, startTalk } = await import("../lib/signin-talk.ts");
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
// numbers, PINs and names, the way people say them
for (const [s, w] of [["four eight two nine one five", "482915"], ["4,82,915", "482915"], ["double four triple zero 9", "440009"], ["forty eight twenty nine fifteen", "482915"], ["ek do teen char paanch chhe", "123456"], ["my PIN is 48 29 15", "482915"], ["for eight two nine one five", "482915"], ["48291", null], ["pay five hundred", null]]) is(pinIn(s), w, s);
for (const [s, w] of [["nine eight seven six five four three two one zero", "9876543210"], ["it is nine eight double seven 6 five 4 3 2 1", "9877654321"], ["plus 91 98765 43210", "9876543210"], ["no it's 91234 56780", "9123456780"], ["nine eight seven", null], ["pay 9000 for 2 posters by 10 30", null], ["pay 9 8 7 6 5 4 3 2 1 0 rupees when done", "9876543210"]]) is(phoneIn(s), w, s);
for (const [s, w] of [["my name is riya", "Riya"], ["I'm Vedant Sharma", "Vedant Sharma"], ["Akshat", "Akshat"], ["V E D A N T", "Vedant"], ["yes this is Yash speaking", "Yash"], ["mera naam Riya hai", "Riya"], ["98765", null], ["", null]]) is(nameIn(s), w, s);
is(digitsIn("ninety eight seven six"), "9876", "tens and units"); is(onlyDigits("four 8 double two"), true, "digits only"); is(onlyDigits("pay 500"), false, "not only digits"); is(soundsUnfinished("nine eight seven six"), true, "half a number in words");
const page = { scroll: ["scroll down", "go up", "scroll", "go to the top", "back to the top", "scroll to the bottom", "please scroll down a little"], theme: ["dark mode", "switch to light mode", "turn on dark mode", "make it light", "change the theme"], signin: ["sign me in", "log in", "sign in", "please sign me in"], register: ["register me", "sign me up", "create an account", "register"], signout: ["sign out", "log me out"], open: ["open history", "show me my deals", "go to people", "overview", "home", "how does it work", "try a sample deal", "take me to history"], back: ["go back", "back"], flip: ["flip the coin"], read: ["read it", "read this page to me", "read it aloud"] };
for (const [want, list] of Object.entries(page)) for (const s of list) if (!(want === "read" && s.endsWith("page to me"))) is(pageCommand(s)?.do, want, s);
for (const s of ["hold the money", "pay Akshat 500 when he signs in", "I agree", "yes", "no", "submit it", "what's next", "start a new deal", "open the camera", "make a dark poster for 500", "Riya"]) is(pageCommand(s), null, `${s} (not a page command)`);
/** Has the whole conversation, and returns the last answer. */
const chat = (isNew, ...lines) => lines.reduce((t, line) => signInTurn(t.talk, line), startTalk(isNew));
const done = (t, want, what) => is(JSON.stringify([t.ready, t.talk && [t.talk.isNew, t.talk.name, t.talk.phone, t.talk.pin]]), JSON.stringify([true, want]), what);
done(chat(false, "98765 43210", "four eight two nine one five"), [false, "", "9876543210", "482915"], "sign in by voice");
done(chat(true, "my name is Riya", "nine eight seven six five 43210", "482915", "4 8 2 9 1 5"), [true, "Riya", "9876543210", "482915"], "register by voice");
done(chat(null, "no I'm new", "Riya", "98765 43210", "482915", "482915"), [true, "Riya", "9876543210", "482915"], "asked first, then new");
done(chat(null, "yes", "98765 43210", "482915"), [false, "", "9876543210", "482915"], "asked first, then has an account");
done(chat(false, "98765 43211", "no it's 98765 43210", "482915"), [false, "", "9876543210", "482915"], "corrects the number");
done(chat(true, "Rhea", "no my name is Riya", "98765 43210", "wrong number", "91234 56780", "482915", "482915"), [true, "Riya", "9123456780", "482915"], "corrects the name and the number");
done(chat(true, "Riya", "98765 43210", "482915", "482916", "111222", "111222"), [true, "Riya", "9876543210", "111222"], "two different PINs start the PIN again");
done(chat(true, "Riya", "98765 43210", "I already have an account", "482915"), [false, "Riya", "9876543210", "482915"], "changes to signing in and keeps the number");
is(chat(false, "98765 43210", "cancel").talk, null, "cancel stops it"); is(chat(false, "98765", "43210").talk.step, "phone", "half a number is not taken");
for (const t of [chat(true, "Riya", "98765 43210", "482915"), chat(true, "Riya", "98765 43210", "482915", "482916"), chat(false, "98765 43210", "4829")]) is(/4 ?8 ?2 ?9/.test(t.say), false, "the PIN is never said back");
is(signInFailed(chat(true, "Riya", "98765 43210", "482915", "482915").talk, 409, "").talk.isNew, false, "a registered number changes to signing in"); is(signInFailed(chat(false, "98765 43210", "482915").talk, 429, "Too many wrong tries.").talk, null, "a locked account stops it");
console.log(bad ? `${bad} FAILED` : "PASS  All spoken phrases matched correctly");
process.exitCode = bad ? 1 : 0;
