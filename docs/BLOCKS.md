# Shopline service blocks (plug-and-play)

Shopline is organised around small, composable service blocks. New features should call these
blocks instead of rewriting channel/stock/agent logic.

## Conversation turn block — `src/lib/blocks/chat.ts`

`runConversationTurnBlock({ store, channel, localKey, message, detectedLang, kind, customerPhone, customerName, customerLang })`

- Finds or creates the conversation for `(store, channel, localKey)`.
- Runs the order brain (`processIncomingMessage` → extraction → deterministic catalog resolution
  → Prism gate → reply → persistence → stock decrement).
- Persists customer/shop messages, draft, suggestions and orders.
- Returns the updated conversation and turn result.

Every channel uses this block:
- Web test window / customer link → `/api/chat/turn`
- WhatsApp webhook and simulator → `channel: "whatsapp"`
- Phone agent tool and simulator → `channel: "call"`

**Adding a new channel** (e.g. SMS, Instagram DM):
1. Add a channel entry in `src/lib/blocks/channels.ts`.
2. Create an endpoint that authenticates the incoming message, then calls
   `runConversationTurnBlock(..., channel: "your_channel")`.
3. If it needs outbound delivery, add a delivery adapter that calls
   `formatOrderAlertBlock` / reply text from the result.

## Inventory block — `src/lib/blocks/inventory.ts`

- `createProductBlock(storeId, input)` — validated product creation + initial stock movement.
- `updateProductBlock(storeId, productId, patch)` — validated edits + audited stock changes.
- `deleteProductBlock(storeId, productId)`
- `adjustStockBlock(storeId, productId, delta, { reason, source })`
- `getStockMovementsBlock(storeId, limit)`
- `inventoryOverviewBlock(storeId)` — products, low stock, out-of-stock, stock value.

Use these blocks for new stock features (QR, POS, bulk imports) so validation and the stock
activity log always stay consistent.

## Agent task block registry — `src/lib/agent.ts`

`AGENT_TASK_BLOCKS` lists all agents available through `/api/agents/run`. Each block declares
`{ id, label, description, requiresPrompt?, run(store, prompt?) }`.

**Adding a new agent**:
1. Write a handler returning `AgentRunResult` (headline, summary, steps, actions, coworkBrief).
2. Register it in `AGENT_TASK_BLOCKS`.
3. It is immediately listed by `GET /api/agents/run` and callable via `POST /api/agents/run`.

Existing blocks: `daily_brief`, `order_triage`, `khata_followup`, `restock_plan`, `custom`.

## Notification block — `src/lib/blocks/notifications.ts`

`formatOrderAlertBlock(order)` builds consistent owner alerts for any delivery adapter.

## Order-turn edge handling

- Empty catalog: short-circuits before the LLM with a clear message (never invents products).
- A new valid item while an item is pending clears the stale pending item.
- Customer questions mid-draft are answered without losing the draft or looping.
- Plain “no” cancels; stale/deleted draft products are sanitised before each turn.
- Unknown-item suggestions come from in-stock catalog items, never hard-coded sample products.


## Customers CRM block

- `upsertCustomerContact` — captures every WhatsApp/call contact automatically (name, phone, language, channel, last contact) when a conversation starts or an order is placed.
- `listCustomers` / `getCustomerDetail` / `updateCustomer` — aggregate order count, spend, last order, udhaar and chat history; editable notes, tags, name and promotional opt-in.
- `notifyCustomerOrderStatus` — sends an order-status WhatsApp update through the Shopline line in the customer's language when the shopkeeper advances an order; logs the message in the customer conversation.
- `sendManualCustomerMessage` — sends a one-to-one WhatsApp reply from the shopkeeper's Customers tab and records it in the shared conversation.
- `/api/customers` endpoints are store-authenticated, so the same customer book plugs into web, WhatsApp and phone channels.
