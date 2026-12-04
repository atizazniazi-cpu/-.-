# NIAZI X MD — MINI BOT

WhatsApp Web multi-device bot starter built with Node.js and Baileys. Includes a responsive RGB-neon pairing page and 100+ command names/aliases across general, text, fun, math, conversion, group-info and sticker categories.

## Commands
Use `.menu` or `.help` to view the command list. Prefix defaults to `.`. Commands include text helpers, time/date, group information, safe fun commands, arithmetic, unit conversions and image-to-sticker. Group commands are read-only; the bot does not mass-message or automatically add members.

## Render setup
1. Connect this GitHub repository to Render as a Web Service.
2. Build command: `npm install`; Start command: `npm start`; Health check: `/health`.
3. Set `PAIRING_SECRET` to a long private value in Render, `OWNER_NUMBER` to your own number in international digits-only format, and `BOT_PREFIX` to `.`.
4. Open the service URL, enter your WhatsApp number including country code and the private pairing key, then request the pairing code.
5. In WhatsApp, open Linked devices → Link a device → Link with phone number instead.

## Important
- Pair only a WhatsApp account you own. Never share the pairing code or pairing key.
- This is an unofficial WhatsApp Web client; use it responsibly and follow WhatsApp terms. Do not spam or send unsolicited bulk messages.
- Render Free may sleep after inactivity and has an ephemeral filesystem. The bot is not guaranteed to stay online 24/7, and its linked session may be lost after restarts. A persistent disk/always-on service may require a paid plan.
