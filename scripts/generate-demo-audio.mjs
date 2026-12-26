// Generate the demo voice notes with Sarvam Bulbul v4 Flash.
// Usage: SARVAM_API_KEY=... node scripts/generate-demo-audio.mjs
import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve(process.cwd(), "public", "demo");
const KEY = process.env.SARVAM_API_KEY;

if (!KEY) {
  console.error("SARVAM_API_KEY is required (run with .env.local loaded, e.g. `set -a && . ./.env.local`).");
  process.exit(1);
}

const NOTES = [
  {
    file: "order-1.mp3",
    text: "भैया, दो किलो आटा और एक दूध भेज दो।",
    language_code: "hi-IN",
    speaker: "shubh_hi_customer",
  },
  {
    file: "order-2.mp3",
    text: "एक लीटर वाला दूध भेज दो।",
    language_code: "hi-IN",
    speaker: "shubh_hi_customer",
  },
  {
    file: "order-3.mp3",
    text: "हाँ, भेज दो।",
    language_code: "hi-IN",
    speaker: "shubh_hi_customer",
  },
  {
    file: "order-tamil.mp3",
    text: "அண்ணா, இரண்டு கிலோ மாவு, ஒரு லிட்டர் பால், இரண்டு மேகி அனுப்புங்கள்.",
    language_code: "ta-IN",
    speaker: "shubh_enhi_ads",
  },
  {
    file: "khata-1.mp3",
    text: "रमेश को पाँच सौ रुपये का उधार लिख दो।",
    language_code: "hi-IN",
    speaker: "shubh_hi_customer",
  },
  {
    file: "ask-1.mp3",
    text: "आज कितने ऑर्डर आए और रमेश का कितना उधार बाकी है?",
    language_code: "hi-IN",
    speaker: "aparna_hi_customer",
  },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const note of NOTES) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "api-subscription-key": KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: note.text,
      language_code: note.language_code,
      model: "bulbul:v4-flash",
      speaker: note.speaker,
      output_audio_codec: "mp3",
      speech_sample_rate: 22050,
    }),
  });
  if (!res.ok) {
    console.error("Failed", note.file, res.status, await res.text());
    process.exit(1);
  }
  const data = await res.json();
  const b64 = data.audios?.[0];
  if (!b64) {
    console.error("No audio returned for", note.file);
    process.exit(1);
  }
  const outFile = path.join(OUT_DIR, note.file);
  fs.writeFileSync(outFile, Buffer.from(b64, "base64"));
  console.log("wrote", outFile, fs.statSync(outFile).size, "bytes");
}
