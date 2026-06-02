# Connecting WhatsApp to Ledgr — Setup Guide for CAs

This guide turns on the **real** WhatsApp automation in Ledgr: clients send documents
to your WhatsApp, they land in your WhatsApp Hub as “to review”, you accept/reject (rejections
auto-reply with your reason), and reminders + invoices go out automatically.

It is written for a CA, not an engineer. Total time: **~45–60 minutes of clicking**,
plus **a few hours to a couple of days** waiting for Meta to approve your message
templates. Everything in Ledgr is already built — you're just connecting your own
WhatsApp account.

---

## Before you start — read this once

WhatsApp has **two different products** with the same name:

| | WhatsApp Business **App** | WhatsApp Business **Platform (Cloud API)** |
|---|---|---|
| What it is | The app on your phone | The official API that Ledgr connects to |
| Who uses it | You, manually | Software (Ledgr), automatically |

**A phone number can only be on ONE of these at a time.** If your business number is
currently in the WhatsApp Business *app* on your phone, you have two choices:

1. **Recommended:** use a **new/separate number** for Ledgr (a spare SIM, a landline
   that can receive a verification call, or a virtual number). Your staff keep using
   the existing number on their phones as normal.
2. **Or** migrate your existing number to the Cloud API — but then it **stops working
   in the WhatsApp app** on phones. Most firms don't want this.

> ✅ **Easiest path:** dedicate one new number to Ledgr. That's the "business number"
> clients will send documents to.

You also need: a **Facebook/Meta account**, a few minutes, and (for going live) Ledgr
**running on a public web address** (your deployed server) — Meta can't deliver
messages to a laptop on `localhost`.

---

## Step 1 — Create a Meta Business account (5 min)

1. Go to **https://business.facebook.com** and log in with a Facebook account
   (create one if needed — it does not need a Facebook page or posts).
2. Click **Create account** → enter your **firm name**, your name, and business email.
3. You now have a **Meta Business Portfolio**. Done.

---

## Step 2 — Create a Developer App and add WhatsApp (10 min)

1. Go to **https://developers.facebook.com** → log in → **My Apps** → **Create App**.
2. Choose use case **"Other"** → app type **"Business"** → give it a name
   (e.g. *"Ledgr WhatsApp"*) and select the Business Portfolio from Step 1.
3. On the app dashboard, find **WhatsApp** in the product list → click **Set up**.
4. Meta instantly gives you a free **test number** and a **temporary token** so you
   can try things before adding your real number.

---

## Step 3 — Add your real business number (10 min)

1. In the app dashboard → **WhatsApp → API Setup** → **"Add phone number"**.
2. Enter your firm's display name and the **dedicated number** (the one from
   "Before you start"). Meta verifies it by **SMS or call** — so the number must be
   reachable.
3. Once verified, the number is registered to the Cloud API.

> ⚠️ After this, that number can no longer be opened in the WhatsApp app on a phone.
> That's expected — it now belongs to Ledgr.

---

## Step 4 — Get your credentials (where the "token and all" come from) (10 min)

You need **4 values**. Here's exactly where each lives:

| Value | Where to find it |
|-------|------------------|
| **Phone number ID** | App dashboard → **WhatsApp → API Setup** → it's shown under your number (a long number, *not* the phone number itself) |
| **WhatsApp Business Account (WABA) ID** | Same **API Setup** page, shown at the top |
| **Permanent access token** | See below — don't use the temporary one for production |
| **App Secret** | App dashboard → **App Settings → Basic** → **App Secret** (click *Show*) |

### Getting a *permanent* access token (important)
The token on the API Setup page **expires in 24 hours**. For production you need a
permanent one, created via a "System User":

1. Go to **business.facebook.com** → **Business Settings** (gear icon).
2. **Users → System Users** → **Add** → name it *"Ledgr"*, role **Admin** → Create.
3. Click **Add Assets** → assign your **App** and your **WhatsApp Account** to this
   system user, with **Full control**.
4. Click **Generate new token** → select your app → choose these permissions:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
5. Set expiry to **Never** → **Generate**. **Copy the token now** — it's shown once.

That long token is your `WHATSAPP_ACCESS_TOKEN`.

---

## Step 5 — Create & get message templates approved (where + why) (15 min + wait)

When **you** start a conversation (a reminder, an invoice, a rejection note) and the
client hasn't messaged you in the last 24 hours, WhatsApp requires a **pre-approved
template**. (Replies *within* 24 hours of the client messaging you are free-form and
need no template.)

**Where to create them:** App dashboard → **WhatsApp → Message Templates** (or
**business.facebook.com/wa/manage → Manage templates**) → **Create template**.

Create these **3 Utility templates** (category = **Utility**, language = English):

**1. Document reminder** — name: `doc_reminder`
```
Hello {{1}}, this is a reminder from your CA. We are still awaiting your documents
for GST filing (period {{2}}). Please share them here on WhatsApp so we can file on
time. Thank you.
```

**2. Invoice** — name: `invoice_notice`
```
Hello {{1}}, your invoice {{2}} for ₹{{3}} is ready. You can pay instantly via the
UPI link in the next message. Thank you — {{4}}.
```

**3. Document rejected** — name: `doc_rejected`
```
Hello {{1}}, the document you sent ({{2}}) could not be accepted. Reason: {{3}}.
Please re-share the corrected document. — verified by your CA.
```

Submit each for review. **Meta approves Utility templates fast — usually minutes to a
few hours, occasionally up to a day.** You'll see status **Approved** turn green.

> 💡 `{{1}}`, `{{2}}` … are placeholders Ledgr fills in (client name, period, amount).

---

## Step 6 — Put the credentials into Ledgr (5 min)

You enter your own credentials **inside the app** — no server access or code needed. Each
firm connects its **own** WhatsApp number; your token is encrypted and never shown again.

**Settings → WhatsApp → "Enter WhatsApp credentials"**, then fill in:

| Field | Where it came from (Step 4) |
|-------|------------------------------|
| **Access token** | Your *permanent* token |
| **Phone number ID** | API Setup page |
| **WhatsApp Business Account ID** | API Setup page (optional) |
| **App secret** | App → Settings → Basic |
| **Verify token** | Any phrase you choose — you'll paste the *same* phrase into Meta in Step 7 |

Click **Save credentials**. The status flips to **Connected** and the mode switches from
*test* to *meta* automatically. Then turn on **Enable WhatsApp** and (optionally) **Auto-send
reminders**.

> **One-click option:** if your Ledgr provider has set up Meta Embedded Signup, you'll instead
> see a **"Connect with WhatsApp"** button — click it, log into Facebook in the popup, pick your
> number, and you're done. No tokens to copy. (Skip to Step 8.)

> **Self-hosting a single firm?** You can instead set the same values as server env vars
> (`WHATSAPP_PROVIDER=meta`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
> `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`) — these act as a global fallback when a firm
> hasn't entered its own. The in-app credentials always take precedence per firm.

---

## Step 7 — Tell Meta where to send messages (the webhook) (5 min)

This is how documents actually arrive. Meta needs your Ledgr web address.

1. App dashboard → **WhatsApp → Configuration → Webhook** → **Edit**.
2. **Callback URL:** `https://YOUR-LEDGR-DOMAIN/api/whatsapp/webhook`
   *(must be HTTPS and publicly reachable — your deployed server, not localhost)*
   *Tip: the Settings → WhatsApp panel shows this exact URL with a **Copy** button.*
3. **Verify token:** the same phrase you typed into the **Verify token** field in Step 6.
4. Click **Verify and save** — it should turn green instantly. (If it fails, the URL
   isn't reachable or the verify token doesn't match.)
5. Under **Webhook fields**, click **Manage** → **Subscribe** to **`messages`**.

> 🧪 **Want to test before deploying?** On your laptop run `ngrok http 8000` — it gives
> you a temporary public HTTPS URL. Use that as the Callback URL to receive real
> WhatsApp messages locally. (Free ngrok URLs change each restart.)

---

## Step 8 — Go live & test (5 min)

1. From any phone, send a PDF to your **business number** on WhatsApp.
   - The sender's number must match a client's **mobile** saved in Ledgr (that's how
     it's matched). Add the number to a client first if needed.
2. Open **Ledgr → WhatsApp** → the document appears in the WhatsApp Hub (the **By client** and **All documents** tabs), marked **“to review”**, within
   seconds.
3. Click **Accept** (it moves into that client's Documents) or **Reject** with a
   reason (the client gets your rejection note on WhatsApp).
4. The **"Simulate incoming"** test button disappears once you're on the real provider.

🎉 You're live. Reminders now go out on each client's GST cadence, and invoices can be
sent to WhatsApp with a UPI pay link.

---

## What does it cost?

- **The Cloud API itself: free.** No platform fee.
- **Receiving documents & replying within 24h: free.**
- **Proactive messages (reminders, invoices, rejections via template):** a few paise
  each in India — Utility templates are **~₹0.10–0.15 per message**. Reminding 100
  clients monthly ≈ **₹10–15/month**.
- A **dedicated phone number** (one-time, if you buy a new SIM/virtual number).

*(Meta changes pricing periodically — check the official "WhatsApp pricing" page for
current Indian rates.)*

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Webhook "Verify and save" fails | URL must be HTTPS + public; verify token must exactly match `WHATSAPP_VERIFY_TOKEN`; Ledgr backend must be running. |
| Document sent but nothing in the queue | The sender's number isn't saved on any client. Add it to a client's **mobile** field. Also confirm you subscribed to the **messages** webhook field. |
| Reminder/invoice not sent | The template isn't **Approved** yet, or the client messaged >24h ago and the matching template name/category differs. Check template status in WhatsApp Manager. |
| "Token expired" errors | You used the 24-hour temporary token. Create a **permanent System User token** (Step 4). |
| Number won't verify | It's already active in the WhatsApp app — remove it there first, or use a different number. |

---

## Quick reference — the 4 secrets and where they come from

```
WHATSAPP_PHONE_NUMBER_ID   → WhatsApp ▸ API Setup (under your number)
WHATSAPP_ACCESS_TOKEN      → Business Settings ▸ System Users ▸ Generate token (never-expire)
WHATSAPP_APP_SECRET        → App Settings ▸ Basic ▸ App Secret
WHATSAPP_VERIFY_TOKEN      → you invent it; paste the same value into Meta's webhook
```

Need help on any single step? Each Meta screen has a blue **"?"** help link, and
Ledgr's WhatsApp Settings shows your current provider/status so you can confirm the
switch from *mock* to *meta* worked.
