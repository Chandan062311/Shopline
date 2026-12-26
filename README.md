<h1 align="center">Shopline</h1>

<p align="center">
  <strong>Bol ke order. Seedha dukaan tak.</strong><br/>
  A voice-first order desk for Indian kirana stores — customers speak in their language, and the shop listens, asks back, and runs itself.
</p>

<p align="center">
  <a href="https://shopline-khaki.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-shopline--khaki.vercel.app-123B2C?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://shopline-khaki.vercel.app/store"><img src="https://img.shields.io/badge/Shop%20Console-open-F0762B?style=for-the-badge" alt="Shop Console" /></a>
  <a href="https://shopline-khaki.vercel.app/chat"><img src="https://img.shields.io/badge/Customer%20Line-open-F3C550?style=for-the-badge" alt="Customer Line" /></a>
  <a href="https://github.com/Chandan062311/shopline"><img src="https://img.shields.io/badge/Source-GitHub-15231B?style=for-the-badge&logo=github&logoColor=white" alt="Source" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Sarvam%20AI-6%20products%20in%20the%20core%20loop-F3C550?style=flat-square" alt="Sarvam AI" />
  <img src="https://img.shields.io/badge/Sarvam%20Year--End%20Hackathon-Open%20Initiative-123B2C?style=flat-square" alt="Sarvam AI Year-End Hackathon · Open Initiative" />
</p>

<p align="center">
  <img src="docs/screenshots/console.jpg" alt="Shopline shop console and live customer line side by side" width="100%" />
</p>

<p align="center">
  <a href="docs/media/shopline-video2.mp4"><img src="docs/media/shopline-video2-cover-chat.jpg" alt="Shopline 2.0 feature showcase teaser" width="72%" /></a><br/>
  <em>▶ Teaser 2 — feature showcase (58s, vertical) · <a href="docs/media/shopline-video2.mp4">watch the video</a> · <a href="docs/media/shopline-video2-cover.jpg">intro cover</a></em>
</p>

---

## The pitch

A kirana counter already runs on **voice** — WhatsApp voice notes, phone calls, walk-ins, a handwritten udhaar khata and a printed rate list. The shopkeeper listens to each note, remembers who owes what, notices what is running out and messages distributors, usually between customers. Existing kirana apps are type-first and inventory-first. The conversation is still voice, in a different language, code-mixed, with local brand names.

**Shopline makes the voice note itself the interface — for the customer and for the shopkeeper.**

- **For customers:** send a voice note in Hindi, English, Hinglish or Tamil. Shopline understands it, asks back by voice when something is ambiguous (`doodh` → 500ml or 1L?), confirms the total and places a clean, stock-checked order.
- **For shopkeepers:** the order appears on a live dashboard — along with a voice assistant that answers “aaj kitne order aaye?”, writes khata entries, sends voice payment reminders, turns a rate-list photo into a catalog, and drafts a supplier order in the supplier's language.
- **Built with Sarvam AI end to end:** speech in, native-language understanding, decisions, speech out, document reading and translation.

Built for the **Sarvam AI Year-End Hackathon** — Open Initiative track.

---

## Try it live

| Link | What it is | First thing to try |
|---|---|---|
| [**Start your shop**](https://shopline-khaki.vercel.app/login?mode=signup) | Create a real shop account | Sign up with your store name — get your own console and customer link |
| [**Live demo**](https://shopline-khaki.vercel.app/demo) | Seeded shop (`Sharma Kirana Store`) with sample orders and khata | Open directly, then click **🎙 आटा + दूध** in the customer line |
| [**Shop console**](https://shopline-khaki.vercel.app/store) | Shopkeeper dashboard + customer phone panel | Sign in, or open the demo, then try the order flow |
| [**Customer line**](https://shopline-khaki.vercel.app/chat) | Standalone phone view of the demo shop's customer chat | Send the sample voice notes or type an order |

> **New here for your own shop?** Click **Start your shop** on the landing page to create an account and get your own store console + shareable customer line link. The demo store is one click away via **Try live demo** — and a **Create your shop** button inside the demo switches you to your own account.
>
> Desktop shows the **shop console + live customer line side by side**. On smaller screens, the customer line opens from the **Customer line** button.
>
> No microphone? Every demo step has a **sample voice note** — or type in any language. **Channels → Reset demo data** restores the seeded demo store.

### 60-second demo path

| Step | You do | Shopline does | Sarvam behind it |
|---|---|---|---|
| **1** | Click **🎙 आटा + दूध** | Hears “भैया, 2 किलो आटा और 1 दूध भेज दो।”, picks 2 kg Atta, spots ambiguous `doodh`, asks back by voice: 500ml ₹28 / 1L ₹56 / Gold ₹33 | Saaras v4 → 105B → Prism → Bulbul v4 |
| **2** | Click **Amul Taaza Doodh 1L** (or **🎙 1 लीटर वाला**) | Draft: Atta 2 kg ₹64 + Doodh 1L ₹56 = **₹120**; asks to confirm; Prism scores intent and confirmation clarity | 105B → Bulbul reply in Hindi |
| **3** | Click **हाँ, भेज दो** (or **🎙 हाँ, भेज दो**) | Order **#1045** is placed, stock decrements, the order appears in the Order book with the full conversation, Bulbul speaks the receipt | Prism → 105B → Bulbul |
| **4** | Click **🎙 தமிழ் order** | Entire flow runs in Tamil; the shopkeeper's order card gets a Hindi translation | Saaras ta-IN → 105B → Mayura / Sarvam Translate → Bulbul |
| **5** | **Khata → Sample: “Ramesh ko 500 udhaar”** → **Voice reminder** | Ledger updates (Ramesh ₹700 → ₹1200), confirmation is spoken, then a polite reminder voice note is generated in Hindi or a selected language | Saaras → 105B → Bulbul |
| **6** | **Stock → Try sample rate list** | A printed rate list becomes a reviewable catalog: item names, units and prices extracted row by row; edit then add to catalog | Sarvam Vision Document AI |
| **7** | **Ask your store → Sample question** | “आज कितने ऑर्डर आए और रमेश का कितना उधार बाकी है?” → spoken answer from live shop data | Saaras → 105B → Bulbul |
| **8** | **Restock → Draft order** | Low-stock items become a supplier purchase order, translated to the supplier's language | 105B + Mayura / Sarvam Translate |

---

## What you can do with Shopline

- **Voice notes → structured orders** — customers speak in Hindi, English, Hinglish or regional languages; ambiguity becomes a spoken clarification; orders confirm by voice and land on the dashboard with prices and stock checked.
- **Shop accounts + multi-device store** — create your store, sign in from any device, and keep orders, khata and stock in sync on a real server-backed store.
- **Shareable customer line** — every shop gets its own customer link; customers order from the browser or WhatsApp without installing an app.
- **WhatsApp ordering** — customers send voice notes or text on WhatsApp; Shopline replies in their language, logs orders with a WhatsApp badge, and can notify the shop owner. A built-in simulator in Channels lets you try the flow before connecting Meta credentials.
- **Ask your store** — the shopkeeper can ask questions by voice and hear answers from live orders, revenue, khata, stock and expiry.
- **Khata with voice reminders** — add udhaar/payment entries by voice, hear the new balance, generate a polite voice reminder in the customer's language.
- **Rate list → catalog** — snap a printed or handwritten rate list or supplier bill; review extracted rows; import new items and price updates. Or scan a single product pack/price tag with Gemma 4 vision.
- **Stock QR scanner & movement log** — print QR labels for products, scan with your phone camera to check stock in/out or set an exact count; every adjustment is logged with source and reason. Add, edit or delete products from the catalog, with barcode support.
- **Per-shop WhatsApp setup** — each shopkeeper connects their own WhatsApp Business number from Channels: webhook URL, verify token, access token, phone number ID, app secret and owner alerts. Credentials are encrypted at rest; a built-in WhatsApp simulator lets you test before connecting Meta.
- **Phone orders with Sarvam Voice Agents** — a shop-scoped tool and copyable agent instruction let a Sarvam Voice Agents (Samvaad) phone agent take order calls and send them into the same console with a Phone call badge.
- **Shopline Agents (Cowork-style)** — daily shop brief, order triage, khata recovery and restock planning: agents read live store data, show each tool step, draft actions for approval, speak the brief, and export a Cowork handoff brief.
- **Mobile-first console** — sticky tabs, big touch targets, one-tap Call/WhatsApp buttons on customer orders and a clearly labelled **Test customer window** for trying voice orders on the shopkeeper's own device.
- **Smart product search** — semantic search and import matching with EmbeddingGemma 2, so local names and paraphrased items still find the right product.
- **Restock & expiry** — low-stock and expiring-soon signals, supplier order draft and translation in one tap.
- **Live order book** — today's orders, revenue, outstanding udhaar, status pipeline (New → Packing → Out for delivery → Delivered), new-order toast, stock adjustments, channel badges and Call/WhatsApp shortcuts.

---

## Built with Sarvam AI

| Sarvam product | What it powers |
|---|---|
| **Saaras v4** — speech to text | Customer voice notes and shopkeeper voice commands in 23 languages, with auto language detection and code-mixed speech |
| **Sarvam 105B** via **Token Factory** | Understands orders and khata entries, writes native-language replies, answers shop questions, drafts reminders and supplier orders |
| **Token Factory — EmbeddingGemma 2** | Semantic product search, import matching, and a meaning-based fallback when an item isn't found by exact words |
| **Token Factory — Gemma 4 (vision)** | Reads a product pack or price-tag photo and turns it into a reviewable catalog item |
| **Sarvam Prism** — Decisions API | Calibrated confidence signals on intent and confirmation; decides when Shopline should ask again instead of placing an order |
| **Bulbul v4 Flash** — text to speech | Speaks clarifications, confirmations, receipts, answers, khata confirmations and reminders in the customer's language |
| **Sarvam Vision** — Document AI | Reads rate lists and supplier invoices into structured items, units and prices for review before import |
| **Mayura / Sarvam Translate** | Bridges languages: Tamil orders get Hindi shop notes, supplier orders are translated, reminders and questions localise |
| **Sarvam Voice Agents (Samvaad)** | A phone agent can call the shop's order tool on each turn so callers place orders by voice; the same pipeline saves them with a Phone call badge |

Every experience in Shopline is powered by live Sarvam API calls — nothing is mocked. The Sarvam API key stays server-side.

---

## How it works at a glance

```mermaid
flowchart LR
  A["🎙 Customer voice note / text<br/>Hindi · English · Hinglish · Tamil"] --> B["Shopline<br/>understands · asks back · confirms"]
  B --> C["📋 Structured order<br/>items · stock · totals"]
  C --> D["🏪 Shopkeeper console<br/>orders · khata · stock · restock · ask"]
```

1. A customer sends a voice note in their language.
2. Shopline transcribes it, understands the order in the shop's own catalog, and speaks back — asking a question when something is ambiguous, confirming when ready.
3. A confirmed order lands on the shopkeeper's dashboard with stock updated.
4. The shopkeeper can run the counter by voice too: ask the shop, write khata, send reminders, turn a rate list into stock and draft supplier orders.

---

## A look inside

| Khata — voice entry + voice reminder | Stock — rate list → review → catalog |
|:---:|:---:|
| ![Khata with voice entry and reminder](docs/screenshots/khata.jpg) | ![Rate list extraction preview](docs/screenshots/stock-document-ai.jpg) |
| **Restock — supplier draft + translation** | **Customer line — standalone phone view** |
| ![Restock supplier draft](docs/screenshots/restock.jpg) | ![Customer chat on mobile-style page](docs/screenshots/customer-chat.jpg) |

<details>
<summary><b>Landing page screenshot</b></summary>
<br/>
<img src="docs/screenshots/landing.jpg" alt="Shopline landing page" width="100%" />
</details>

---

## Tech & demo notes

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Postgres (Neon), deployed on Vercel.
- **Demo data:** a fictional shop (`Sharma Kirana Store`) is seeded with a realistic kirana catalog, sample orders and khata. The console lets you rename the store, switch its language and connect WhatsApp; **Channels → Reset demo data** restores the seed.
- **Store data:** shopkeeper accounts and store data live on a server-backed Postgres database, so orders, khata, stock and customer chats persist and sync across devices. New accounts start clean with an empty catalog and a 3-step setup checklist (add products, connect channels, try the test window).
- **Channels:** customers order on the shop's **WhatsApp** number or **phone line** (Voice Agents); the shareable customer link and the console's **Test customer window** are for web fallback/testing. WhatsApp credentials are entered per shop in Channels and encrypted at rest; a simulator works before Meta credentials are connected. The phone window in the console is intentionally a test window on the shopkeeper's own device.
- **Stock:** products support barcodes, printable QR labels and a camera/manual QR scanner. Stock changes from QR scans, quick adjustments and product edits are recorded in a stock activity log with reason and source.

---

## Run locally

**Prerequisites:** Node.js 20+ and npm, plus a Postgres database (e.g. free Neon) and a Sarvam API key.

```bash
git clone https://github.com/Chandan062311/shopline.git
cd shopline

cp .env.example .env.local
# set SARVAM_API_KEY (https://indus.sarvam.ai/key-management)
# and DATABASE_URL (Postgres connection string, sslmode=require)
# optional: WHATSAPP_* vars for live WhatsApp ordering

npm install
npm run db:migrate   # creates the store tables
npm run dev
# http://localhost:3000
```

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run build       # production build
```

---

## Roadmap

- Sarvam Voice Agents phone line and outbound udhaar reminder calls.
- Handwritten khata → ledger import, and sending supplier orders/reminders directly on WhatsApp.
- Multi-shop and staff accounts with role-based access, supplier contact book, printing/POS export.
- WhatsApp OTP sign-in and richer customer inbox for shopkeepers.

---

## Hackathon

- **Event:** Sarvam AI Year-End Hackathon · Dec 25–30, 2026
- **Track:** Open Initiative
- **Sarvam products used:** Saaras v4 · Bulbul v4 Flash · Sarvam 105B · Token Factory (EmbeddingGemma 2, Gemma 4 vision) · Sarvam Prism · Sarvam Vision (Document AI) · Mayura / Sarvam Translate
- **Languages:** 11+ Indian languages across the experience (Saaras 23, 105B 11, Bulbul 11, Translate 11–23, Document AI 23)

Built by [Chandan](https://github.com/Chandan062311) for the Sarvam AI Year-End Hackathon.

<p align="center"><em>Made for the kirana counter. Speak your language.</em></p>
