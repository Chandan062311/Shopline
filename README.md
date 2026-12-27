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
  <img src="https://img.shields.io/badge/Sarvam%20AI-10%20products%20%26%20integrations-F3C550?style=flat-square" alt="Sarvam AI" />
  <img src="https://img.shields.io/badge/Sarvam%20Year--End%20Hackathon-Open%20Initiative-123B2C?style=flat-square" alt="Sarvam AI Year-End Hackathon · Open Initiative" />
</p>

<p align="center">
  <img src="docs/screenshots/console.jpg" alt="Shopline shop console with the test customer window alongside" width="100%" />
</p>

<p align="center">
  <a href="docs/media/shopline-video2.mp4"><img src="docs/media/shopline-video2-cover-chat.jpg" alt="Shopline 2.0 feature showcase — Ramesh and Priya talk about the app" width="72%" /></a><br/>
  <em>▶ Shopline 2.0 — feature showcase (58s, vertical) · <a href="docs/media/shopline-video2.mp4">watch the video</a> · <a href="docs/media/shopline-video2-cover.jpg">intro cover</a></em>
</p>

<p align="center">
  <a href="docs/media/shopline-video3.mp4"><img src="docs/media/shopline-video3-cover.jpg" alt="Shopline 2.1 — zero-setup WhatsApp line and customer book" width="72%" /></a><br/>
  <em>▶ Shopline 2.1 — zero-setup WhatsApp line + Customers CRM (58s, vertical) · <a href="docs/media/shopline-video3.mp4">watch the video</a> · <a href="docs/media/shopline-video3-cover-chat.jpg">chat cover</a> · <a href="docs/media/shopline-video3-cover-crm.jpg">CRM cover</a></em>
</p>

---

## The pitch

A kirana counter already runs on **voice** — WhatsApp voice notes, phone calls, walk-ins, a handwritten udhaar khata and a printed rate list. The shopkeeper listens to each note, remembers who owes what, notices what is running out and messages distributors, usually between customers. Existing kirana apps are type-first and inventory-first. The conversation is still voice, in a different language, code-mixed, with local brand names.

**Shopline makes the voice note itself the interface — for the customer and for the shopkeeper.**

- **For customers:** send a voice note in Hindi, English, Hinglish or a regional language. Shopline understands it, asks back by voice when something is ambiguous (`doodh` → 500ml or 1L?), confirms the total and places a clean, stock-checked order — without downloading an app.
- **For shopkeepers:** every order lands on a mobile-first console, along with a voice assistant that answers “aaj kitne order aaye?”, writes khata entries, sends voice payment reminders, turns a rate-list photo into a catalog, scans QR stock labels and drafts a supplier order in the supplier's language.
- **Built with Sarvam AI end to end:** speech in, native-language understanding, decisions, speech out, document reading, semantic search, vision and translation.

**The New Year resolution:** stop running the shop from memory and paper — let one WhatsApp line take the order, remember the customer and handle the morning admin.

Built for the **Sarvam AI Year-End Hackathon** — Open Initiative track.

---

## Try it live

| Link | What it is | First thing to try |
|---|---|---|
| [**Start your shop**](https://shopline-khaki.vercel.app/login?mode=signup) | Create a real shop account | Sign up with your store name — get your console, assigned Shopline WhatsApp line and customer link |
| [**Live demo**](https://shopline-khaki.vercel.app/demo) | Seeded shop (`Sharma Kirana Store`) with sample orders and khata | Open directly, then click **🎙 आटा + दूध** in the customer line |
| [**Shop console**](https://shopline-khaki.vercel.app/store) | Shopkeeper dashboard + customer test window | Sign in, or open the demo, then try the order flow |
| [**Customer line**](https://shopline-khaki.vercel.app/chat) | Standalone phone view of the demo shop's customer chat | Send the sample voice notes or type an order |

> **New here for your own shop?** Click **Start your shop** on the landing page to create an account and get your own store console + shareable customer line link. The demo store is one click away via **Try live demo** — and a **Create your shop** button inside the demo switches you to your own account.
>
> Desktop shows the **shop console + live customer line side by side**. On smaller screens, the customer line opens from the **Customer line** button.
>
> No microphone? Every demo step has a **sample voice note** — or type in any language. **Settings → Reset demo data** restores the seeded demo store and clears saved channel credentials.

### 60-second demo path

| Step | You do | Shopline does | Sarvam behind it |
|---|---|---|---|
| **1** | Click **🎙 आटा + दूध** | Hears “भैया, 2 किलो आटा और 1 दूध भेज दो।”, picks 2 kg Atta, spots ambiguous `doodh`, asks back by voice: 500ml ₹28 / 1L ₹56 / Gold ₹33 | Saaras v4 → Sarvam 105B → Prism → Bulbul v4 |
| **2** | Click **Amul Taaza Doodh 1L** (or **🎙 1 लीटर वाला**) | Draft: Atta 2 kg ₹64 + Doodh 1L ₹56 = **₹120**; asks to confirm; Prism scores intent and confirmation clarity | 105B → Bulbul reply in Hindi |
| **3** | Click **हाँ, भेज दो** (or **🎙 हाँ, भेज दो**) | Order **#1045** is placed, stock decrements, the order appears in the Order book with the full conversation, Bulbul speaks the receipt | Prism → 105B → Bulbul |
| **4** | Click **🎙 தமிழ் order** | Entire flow runs in Tamil; the shopkeeper's order card gets a Hindi translation | Saaras ta-IN → 105B → Mayura / Sarvam Translate → Bulbul |
| **5** | **Khata → Sample: “Ramesh ko 500 udhaar”** → **Voice reminder** | Ledger updates (Ramesh ₹700 → ₹1200), confirmation is spoken, then a polite reminder voice note is generated in Hindi or a selected language | Saaras → 105B → Bulbul |
| **6** | **Stock → Try sample rate list** | A printed rate list becomes a reviewable catalog: item names, units and prices extracted row by row; edit then add to catalog | Document AI |
| **7** | **Ask your store → Sample question** | “आज कितने ऑर्डर आए और रमेश का कितना उधार बाकी है?” → spoken answer from live shop data | Saaras → 105B → Bulbul |
| **8** | **Restock → Draft order** | Low-stock items become a supplier purchase order, translated to the supplier's language | 105B + Mayura / Sarvam Translate |

### More things to try

| Where | Try this | What it shows |
|---|---|---|
| **Settings → Your Shopline WhatsApp line** | Copy or open your prefilled wa.me link and shop code | The shared Shopline number assigned to every shop, with automatic routing to your shop |
| **Settings → Test WhatsApp ordering** | Send “2 kg atta aur 1 doodh bhej do” or any order text | The same WhatsApp ordering brain customers get — options, clarifications, confirmation and a real order |
| **Settings → Customer test window** | Open the labelled test window on your phone | The shopkeeper's own-device test of voice ordering; customers are served on WhatsApp and phone calls |
| **Stock → QR label / QR scan** | Print a product QR label, then scan it with the phone camera or enter the code | Stock in/out, exact counts and a running stock activity log with source and reason |
| **Stock → Scan product photo** | Upload a pack or price-tag photo | Gemma 4 vision reads it into a reviewable catalog row |
| **Agents → Daily shop brief / Ask your agent** | Run a brief or ask a free-form question about live orders, stock, expiry and credit | Agents read real store data, show each step, and return approval-gated actions |
| **Agents → Cowork handoff brief** | Copy or download the brief | A ready-to-use agent brief for Sarvam Cowork workflows |
| **Settings → Your voice for reminders** | Record or upload a 10–15 second consent clip | Saves your cloned voice through Content Studio; Khata and Agents reminders then play in your own voice (with standard voice fallback) |
| **Orders** | Toggle order stages: New → Packing → Out for delivery → Delivered | Live order pipeline; the customer gets a WhatsApp status update automatically |
| **Customers** | Search a saved WhatsApp contact, open their profile, add notes/tags, send a manual WhatsApp reply, view orders, udhaar and recent chat | Automatic customer book + relationship history from your Shopline line |

---

## What you can do with Shopline

- **Voice notes → structured orders** — customers speak in Hindi, English, Hinglish or regional languages; Saaras transcribes, Dictate cleans the text with the shop's catalog brand names and numbers, and ambiguity becomes a spoken clarification; orders confirm by voice and land on the dashboard with prices and stock checked.
- **One order brain across channels** — WhatsApp voice notes and text, phone calls through Voice Agents, and the web test window all share the same conversation, draft, clarification and checkout logic.
- **Shop accounts + multi-device store** — create your store, sign in from any device, and keep orders, khata, stock and conversations in sync on a server-backed Postgres store.
- **Shareable customer line** — every shop gets its own customer link; customers can order from the link without installing an app.
- **Shopline shared WhatsApp line — zero setup** — every new shop gets an assigned Shopline WhatsApp line automatically on signup. Settings shows the number, a prefilled WhatsApp link and the shop code; customers tap the link to order and messages route to the right shop. Replies and owner alerts go out from the branded Shopline WhatsApp profile (logo, about, description and website). Shopkeepers never touch Meta credentials, tokens or webhooks.
- **Customer book & relationships (CRM)** — every WhatsApp and phone contact is saved automatically with name, phone, language, order count, total spend, last order, udhaar balance, notes, tags and promotional opt-in. The mobile **Customers** tab gives a searchable contact book with order history, recent WhatsApp chat, one-tap Call and WhatsApp, manual replies from the Shopline line, and instant order-status updates sent to the customer when the shopkeeper advances an order (New → Packing → Out for delivery → Delivered). STOP/START replies manage promotional opt-in.
- **WhatsApp ordering** — customers send voice notes or text; Shopline replies in their language, offers tappable options, handles follow-ups, logs orders with a WhatsApp badge and can alert the owner. Every shop uses the assigned Shopline WhatsApp line with its own link and shop code — no Meta app, verify token or webhook setup for the shopkeeper. A built-in simulator and Test customer window let you test the flow instantly from the console.
- **Phone orders with Sarvam Voice Agents** — a shop-scoped order tool, copyable agent instructions and a simulator let a Sarvam Voice Agents (Samvaad) phone agent take order calls and save them into the same console with a Phone call badge. Live telephony uses your own Samvaad number/telephony setup.
- **Shopline Agents** — daily shop brief, order triage, khata recovery, restock planning and a free-form “Ask your agent”: agents work over live orders, stock, expiry and credit, show each tool step, speak the brief, and return approval-gated actions — apply order statuses, draft/copy/speak khata reminders, and draft or translate supplier orders. A downloadable Cowork handoff brief is included.
- **Ask your store** — the shopkeeper can ask questions by voice and hear answers from live orders, revenue, khata, stock and expiry.
- **Khata with voice reminders** — add udhaar/payment entries by voice, hear the new balance, generate a polite voice reminder in the customer's language.
- **Your voice for reminders** — record a 10–15 second consent clip once in Settings. Content Studio Instant Voice Cloning saves it, and Khata / Agents reminders then speak in your own voice across languages, with the standard Sarvam voice as fallback. Remove your voice at any time; the shared demo store never saves personal voices.
- **Rate list → catalog** — snap a printed or handwritten rate list or supplier bill; Document AI extracts item names, units and prices for review; import new items and price updates. Or scan a single product pack/price tag with Gemma 4 vision.
- **Stock QR scanner & movement log** — print QR labels for products, scan with your phone camera (or type the code), adjust stock quickly or set an exact count; every adjustment is logged with source and reason. Add, edit or delete products from the catalog, with barcode support, low-stock and expiry signals.
- **Smart product search** — semantic search and import matching with EmbeddingGemma 2, so local names and paraphrased items still find the right product.
- **Restock & expiry** — low-stock and expiring-soon signals, supplier order draft and translation in one tap.
- **Mobile-first console** — sticky tabs, large touch targets, one-tap Call/WhatsApp buttons on customer orders, printable QR labels and a clearly labelled **Test customer window** for trying voice orders on the shopkeeper's own device.
- **Clean onboarding** — new shopkeepers start with a clean shop (no seeded demo data), a 3-step setup checklist, and a demo store that is kept separate from real accounts.

---

## How it works at a glance

```mermaid
flowchart LR
  C1["WhatsApp voice note / text"] --> B["Shopline order engine<br/>understands · asks back · confirms"]
  C2["Phone call via Voice Agents"] --> B
  C3["Customer web line<br/>(test window / fallback)"] --> B
  B --> D["Shopkeeper console<br/>orders · khata · stock · agents"]
  D --> E["Stock QR & activity log"]
  D --> F["Khata & voice reminders"]
  D --> G["Rate list → catalog"]
```

1. A customer sends a voice note or text in their language on WhatsApp, calls the phone line, or uses the customer web line.
2. Shopline transcribes the voice note with Saaras, cleans it with Dictate + catalog vocabulary, understands the order against the shop's own products, asks a clarifying question when needed, and confirms the total.
3. A confirmed order is saved with its channel and conversation, decrements stock and appears on the shopkeeper's console.
4. The shopkeeper can run the counter by voice too: ask the shop, write khata, send reminders, turn a rate list into stock, scan QR labels and draft supplier orders.
5. Every contact is saved to the shop's **Customers** book — with order history, udhaar, notes, tags and opt-in — so the shopkeeper can follow up, send a WhatsApp reply and notify the customer as the order moves.
6. Shopline Agents turn live store data into a morning brief, triage suggestions and approval-gated actions for the shopkeeper to apply.

---

## Built with Sarvam AI

| Sarvam product | What it powers |
|---|---|
| **Sarvam 105B** | Understands voice orders and khata entries, writes native-language replies, answers shop questions, runs the shop agents, and drafts reminders, supplier orders and handoff briefs |
| **Token Factory — EmbeddingGemma 2** | Semantic product search, import matching, and a meaning-based fallback when an item is not found by exact words |
| **Token Factory — Gemma 4 vision** | Reads a product pack or price-tag photo and turns it into a reviewable catalog row |
| **Sarvam Prism** — Decisions API | Calibrated confidence signals on intent and confirmation; decides when Shopline should ask again instead of placing an order |
| **Saaras v4** — speech to text | Customer voice notes and shopkeeper voice commands with automatic Indian-language detection and code-mixed speech |
| **Dictate** | Turns voice notes into clean, send-ready text — removes filler words, formats numbers and applies the shop's catalog vocabulary before an order or khata update |
| **Bulbul v4 Flash** — text to speech | Speaks clarifications, confirmations, receipts, answers, khata confirmations, reminders and agent briefs in Indian languages |
| **Content Studio — Instant Voice Cloning** | Turns the shopkeeper's 10–15 second consent clip into a reusable voice for khata/agent reminders across Indian languages (standard voice fallback, removable any time) |
| **Document AI** — Sarvam Vision | Reads rate lists and supplier invoices into structured items, units and prices for review before import |
| **Mayura / Sarvam Translate** | Bridges languages: Tamil orders get Hindi shop notes, supplier orders are translated, reminders and questions localise |
| **Voice Agents** | Phone-order integration: a shop-scoped order tool, copyable Samvaad agent instructions and a simulator so callers can order by voice; calls save as phone-channel orders |

All AI responses in Shopline come from live Sarvam API calls; the API key stays server-side. Demo voice samples are bundled only so the product can be tried without a microphone.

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

## Run locally

**Prerequisites:** Node.js 20+ and npm, plus a Postgres database (e.g. free Neon) and a Sarvam API key.

```bash
git clone https://github.com/Chandan062311/shopline.git
cd shopline

cp .env.example .env.local
# set SARVAM_API_KEY (https://indus.sarvam.ai/key-management)
# and DATABASE_URL (Postgres connection string, sslmode=require)
# optional: the platform shared Shopline WhatsApp line is configured in server env;
# the WhatsApp simulator and Test customer window work without any Meta setup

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

## Demo & product notes

- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Postgres (Neon), deployed on Vercel.
- **Demo store:** a fictional shop (`Sharma Kirana Store`) is seeded with a realistic kirana catalog, sample orders and khata. **Settings → Reset demo data** restores the seed and clears saved demo channel credentials and routes.
- **Real shops:** new accounts start clean with an empty catalog and a 3-step setup checklist (add products, share your WhatsApp line, try the test window). Store data — products, orders, khata, customer book, stock activity and conversations — persists in Postgres and syncs across devices.
- **Channels:** customers order on the **Shopline WhatsApp line** assigned automatically to every shop, or the **phone line** (Voice Agents); the shareable customer link and console **Test customer window** are for web fallback/testing. The WhatsApp profile is branded by the platform (Shopline logo, about, description, website); replies include the shop name. Real phone calls use your own Samvaad Voice Agents number/telephony setup.
- **Voice reminders:** voice cloning is opt-in and available only on real shop accounts. The browser converts the clip to WAV, the clip is sent to Sarvam Content Studio, and “Remove my voice” deletes the saved voice. Demo never stores a personal voice.
- **Languages:** 10 Indian languages plus English in the app; speech transcription and document reading cover additional languages supported by Sarvam models.

---

## Roadmap

- Connect live Samvaad Voice Agents telephony and outbound udhaar reminder calls.
- WhatsApp OTP sign-in and a shopkeeper takeover inbox for manual replies.
- Content Studio Dubbing for shop announcements, photo/list orders from customers and delivery address/location capture.
- Approved-template broadcasts for offers and payment reminders.
- Handwritten khata → ledger import, supplier contact book, printing/POS export.
- Multi-shop and staff accounts with role-based access.

---

## Hackathon

- **Event:** Sarvam AI Year-End Hackathon · Dec 25–30, 2026
- **Track:** Open Initiative
- **Sarvam products used:** Sarvam 105B · Token Factory (EmbeddingGemma 2, Gemma 4 vision) · Sarvam Prism · Saaras v4 · Bulbul v4 Flash · Dictate · Content Studio (Instant Voice Cloning) · Mayura / Sarvam Translate · Document AI / Sarvam Vision · Voice Agents integration
- **Languages:** 10 Indian languages + English in the app; Sarvam models support up to 23 languages across speech and documents

Built by [Chandan](https://github.com/Chandan062311) for the Sarvam AI Year-End Hackathon.

<p align="center"><em>Made for the kirana counter. Speak your language.</em></p>
