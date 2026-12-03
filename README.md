# NIAZI-MD

Node.js WhatsApp Web bot starter with Pairing Code login and a mobile pairing page.

## Implemented commands
`.menu`, `.help`, `.ping`, `.alive`, `.runtime`, `.owner`, `.time`, `.date`, `.jid`, `.groupinfo`, `.admins`, `.upper`, `.lower`, `.reverse`, `.echo`, `.calc`, `.sticker`, `.as`.

`.as` resends a replied audio message as a WhatsApp voice note; it is not a static audio sticker. The earlier 300-command catalogue is a roadmap, not 300 implemented commands.

## Deploy to Render
1. Connect this repo to Render as a Node Web Service.
2. Build: `npm install`; Start: `npm start`; Health check: `/health`.
3. Set `PAIRING_SECRET` to a long private secret, `OWNER_NUMBER` to your number in international digits-only format, `BOT_PREFIX` to `.`, and `AUTH_DIR` to `./auth_info`.
4. Open the Render URL, enter your phone number with country code and pairing secret, then request the code.
5. WhatsApp → Linked devices → Link a device → Link with phone number instead.

## Free plan caveat
Render Free services can spin down after inactivity and have ephemeral filesystems. Your WhatsApp session may be lost after a restart or spin-down; persistent disks require an eligible paid plan. Do not expect guaranteed 24/7 operation on Free.

## Security
Never commit session files or share pairing codes/secrets. Use only an account you control. This is an unofficial WhatsApp Web client; comply with WhatsApp terms and do not spam.
