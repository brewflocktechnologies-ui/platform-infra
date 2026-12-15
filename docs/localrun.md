# Run the chat locally and test it by hand

Step by step: start everything, set up a workspace for chat, then talk to yourself: **a customer** on a test web page
and **an agent** in the dashboard. About 15 minutes. Written for Windows (PowerShell), Chrome or Edge.

What you will see working: setup in the dashboard, the real chat widget on a customer page, an offer to the agent, replies
both ways, **live updates** (a message shows up within about a second, no refresh), closing from either side, the
supervisor view, and what happens when the live-update server is stopped.

`docs/localdev.md` explains the machine setup (env files, Docker, Node, Java) and where each password is kept. Do that
once first. This page assumes it is done.

## 0. Start everything

Four things must be running. Use **PowerShell**, not Git Bash, for the dashboard (Git Bash rewrites `/bff` into a
Windows path and the dashboard cannot sign in).

**a. Build the widget (once, and after changing it)**

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\FE\CHATWIDGET\MVPDS
npx pnpm@10.16.0 install --filter "@ds/embed..." --filter "@ds/tokens..."
npx pnpm@10.16.0 --filter @ds/tokens run build

cd E:\AGENTICAI-SUPPORT-PLATFORM\FE\CHATWIDGET\platform-widget
npx pnpm@10.19.0 install
npx pnpm@10.19.0 build
```

(`MVPDS` is the design-system monorepo the widget is built from: `git clone https://github.com/brewflocktechnologies-ui/MVPDS.git`
into `FE\CHATWIDGET`. It is a reference clone, not part of the product.)

**b. The shared stack, platform-core, the BFF, the widget host and the customer test page**

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\INFRA\platform-infra
bash scripts/up-local.sh --all
docker compose --profile chat-sim up -d chat-sim widget-host

cd ..\..\BE\platform-core
docker compose up -d app

cd ..\platform-bff
docker compose up -d app
```

platform-core is ready when this prints `200` (the first start after a build can take a minute):

```powershell
curl.exe -s -o NUL -w "%{http_code}" http://api.platform.localhost/actuator/health/readiness
```

**c. The dashboard**

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\FE\DASHBOARD\platform-agentweb
$env:VITE_BFF_BASE = '/bff'
npx pnpm@10.19.0 exec vite --host 0.0.0.0 --port 5173
```

Leave that window open. (First time only: `npx pnpm@10.19.0 install`; do not run it if the design-system kit was installed
from a local build, see that repository's notes.)

**d. Check the addresses**

| Open | You should see |
|---|---|
| http://agentweb.platform.localhost | the sign-in page |
| http://widget.platform.localhost/embed/v1/loader.js | JavaScript (a few KB) |
| http://chat-sim.platform.localhost/embed.html | the "widget on a host page" test page |
| http://api.platform.localhost/actuator/health/readiness | `{"status":"UP"}` |

If one is missing, see "When something does not work" at the end.

## 1. Two browser windows

Open two **separate windows** and put them side by side:

- **Agent window**: http://agentweb.platform.localhost (the dashboard).
- **Customer window**: later, http://chat-sim.platform.localhost/embed.html (a stand-in for a customer's website).

## 2. Sign in as the platform administrator (agent window)

1. Open http://agentweb.platform.localhost. Sign in with `admin@example.test`.
2. The password is `KEYCLOAK_TEST_USER_PASSWORD` in `INFRA\platform-infra\.env`. Never paste it anywhere else.
3. You should land in the dashboard. The left menu has **Tenants** (only administrators see it).

## 3. Pick a tenant, an organization and a workspace

Chat works inside a **workspace** of a **tenant**, and a person can only use it as a member of that workspace.

1. Top bar: click **Tenant: ...** and choose a tenant (for example `Bruno tenantKeyA`). If you have none, create one under
   **Tenants** (name and key), then choose it.
2. **Organizations** → open an organization (or **New organization**), then **New workspace** (for example `Tier 1`).
3. The administrator must be a member of both, because the server decides what you may do from your membership:
   - In the **organization**: tab **Members** → **Add member** → *Platform Admin* → Add.
   - In the **workspace**: open it → tab **Members** → **Add member** → *Platform Admin* → Add.
   - In the workspace's members list, change the role of *Platform Admin* to **Admin** (a plain *Member* may answer chats
     but may not set chat up).
4. The tenant's plan must include human chat. Check **Plan & support**: *Human chat* should be allowed. Without it the chat
   screens say chat is not part of the plan (`CHAT_NOT_ENABLED`).

## 4. Set chat up (agent window)

Left menu **Chat setup**. If it says you are not a member of any workspace, go back to step 3.

1. **Inboxes** → **New inbox**: code `general`, name `General` → Create. (An inbox is the queue chats wait in.)
2. **Widget sites** → **New site**:
   - Name: `Simulator`
   - Inbox: `General`
   - Allowed origins: `http://chat-sim.platform.localhost` (exactly this: it is the address of the test page; no path, no
     trailing slash)
   - Leave **Allow anonymous visitors** on
   - Create site.
3. In the row of the site click **Key**. You see the **widget key** and the **embed tag** a customer's page would carry
   (loader, `data-widget-key`, `data-api`). Click **Copy key**.
4. **Agents** → **Enrol agent**: person *Platform Admin*, capacity `3` → Enrol. Then in that row switch **General** on (the
   agent now takes chats from that inbox).

Wrong values are refused with a plain explanation (for example a code with capital letters, or an origin with a path).

## 5. Get ready to answer (agent window)

1. Left menu **Inbox**. At the top left set your status to **Online**. The line under it reads `0 of 3 conversations`.
2. Keep this page open and in front while you test: the page keeps you "connected" (it sends a heartbeat) and receives the
   offers. If you close it, you stop getting offers.

## 6. Be the customer (customer window)

1. Open `http://chat-sim.platform.localhost/embed.html?key=` followed by the key you copied, for example
   `http://chat-sim.platform.localhost/embed.html?key=abc123.xyz...`.
   Or open the page without `?key=`, paste the key into the **Widget key** field and press **Load widget**.
2. A round green button appears at the bottom right. Click it. A green card says "Hi there".
3. Click **Send us a message**. The chat opens with "Hi! How can we help you today?" and a message box.
   - If the box is greyed out and says *Connecting…* for more than a second or two, or an error appears, see
     "When something does not work".
4. Type `Hello, I need help with my order` and press Enter. Your message appears on the right.

## 7. Answer as the agent (agent window)

1. Within a second or two a card appears at the top of the Inbox: **New chat** with a countdown (`Expires in 29 s`) and
   **Accept** / **Decline**. (It disappears after 30 seconds if nobody answers: then the chat waits in the queue under
   *Waiting for an agent* and you can **Claim** it.)
2. Click **Accept**. The conversation opens with the customer's text.
3. Type `Hi, this is the agent. How can I help?` and press Enter.

## 8. Both directions, live (both windows)

1. **Customer window**: the agent's reply appears in the chat (shown as "Support"). It should arrive within a second.
2. Write another message as the customer, then one as the agent, and watch the other window. Nothing needs a refresh.
   This is the live connection (Centrifugo) at work: messages are pushed, not polled.
3. Optional proof that it is live: in the customer window write a message and look at the agent window right away. With the
   live connection a message shows in about a second; the fallback polling would take 3 to 30 seconds.

## 8b. Alerts, sounds, ticks and typing

Needs the stack of this branch of work: the database migration `V43.7` (applied by `bash scripts/up-local.sh --all`) and the rebuilt
platform-core image (`docker compose up -d --build app` in `BE\platform-core`, native build, 10+ minutes). Keep both windows open; in the
agent window be on **any page except the Inbox** (for example **Team**) for the first part.

1. **New-chat bubble.** As the customer send a first message. In the agent window a number bubble appears on **Inbox** in the left menu
   within a second or two, and the browser tab title starts with `(1)`. Collapse the menu (the sidebar toggle): the bubble moves to the
   corner of the Inbox icon. Open the Inbox: the offer card is there; after you accept and read it the bubble clears.
2. **Sound (agent).** A short two-note chime plays when a new chat offer or a new customer message arrives while you are not looking at that
   conversation. Browsers only allow sound after you have clicked or typed on the page once: click anywhere first. The bell button in the
   top bar (**New chat sound**) switches it off and on (remembered).
3. **Sound (customer).** In the customer window the widget plays a softer chime when an agent message arrives, also when the chat window is
   closed (the launcher then shows a count). Add `data-sound="false"` to the tag to turn it off.
4. **Ticks, customer side.** Under each of the customer's own messages: **Sent** (one tick) once stored, **Delivered** (two ticks) when the
   agent's dashboard has received it, **Seen** (two ticks) once the agent has the conversation open. Watch it change as you accept and open
   the chat in the agent window.
5. **Ticks, agent side.** The same under the agent's own messages (**Sent**, **Delivered**, **Read**) once the customer's widget has received
   and shown them.
6. **Typing.** Start typing in the customer's message box (do not send): in the agent's thread "<customer> is typing" appears and goes away a
   few seconds after you stop or when the message arrives. Type in the agent's box: the customer's chat shows "<agent name> is typing".

Known limits: the "Seen"/"Read" tick uses the design system's own tick, not an accent colour; the chime is only heard after the first click
on a page; the agent-side parts (bubble, sound, ticks, typing in the dashboard) were verified on the mock and by unit tests, and the
customer-side parts and core against the real stack.

## 9. Closing

**Close from the agent**: in the Inbox click **Close chat** → confirm. In the customer window the chat shows **This chat has
ended** with **Start a new chat**.

**Close from the customer**: click **Start a new chat**, **Send us a message**, write something, and accept it as the agent
again. In the customer's chat click the **...** menu (top right of the chat) → **End chat** → confirm. The agent's page
shows the conversation as closed.

## 10. The supervisor view (agent window)

Left menu **Supervise chat** (administrators and supervisors):

1. **Conversations** tab: *Open* shows live chats, *Closed* the finished ones. **Open** on a row shows the whole thread
   read-only. **Close conversation** and **Move to inbox** are available for open ones.
2. **Agents** tab: each agent with status, load (`n / 3 chats`) and whether they are connected.

Left menu **Human Agents** lists the same agents.

## 11. When the live connection is lost

The chat keeps working without live updates, just slower (a few seconds). Try it:

```powershell
docker stop platform-centrifugo
```

1. As the customer write a message. The agent's page still receives it within a few seconds (polling).
2. As the agent reply. The customer sees it within a few seconds.
3. Bring it back:

```powershell
docker start platform-centrifugo
```

Wait about ten seconds. Messages are instant again (the widget and the dashboard reconnect by themselves).

## 12. Things that must be refused

1. **Wrong origin.** In **Chat setup → Widget sites → Edit**, change the allowed origin to `https://elsewhere.example` and
   save. Reload the customer page, open the widget, click *Send us a message*: it says the chat is **not available from
   this site**. Put the origin back.
2. **Turned off site.** **Disable** the site. The widget says chat is turned off. **Enable** it again.
3. **Not an agent.** Open the Inbox as a person who is a workspace member but not enrolled: it says you are not an agent.

## 13. Automated version of this test

The same flow runs in a real browser without you:

```powershell
cd E:\AGENTICAI-SUPPORT-PLATFORM\INFRA\platform-infra
node tests/chat-setup.mjs          # once: demo tenant, workspace, inbox, widget site and ten agents (writes tests/chat-setup.local.json)
cd ..\..\FE\CHATWIDGET\platform-widget
npx pnpm@10.19.0 test:live
```

It prints two passing tests (a visitor chatting with an agent through the real widget including a pushed message, closing
from both sides, and a wrong-origin refusal).

## When something does not work

| What you see | Why, and what to do |
|---|---|
| The dashboard cannot sign in / "BFF" errors | The dashboard was started from Git Bash. Start it from PowerShell with `$env:VITE_BFF_BASE = '/bff'`. Check `http://agentweb.platform.localhost/bff/session` answers `{"authenticated":false}`. |
| Chat setup says "not a member of any workspace" | You are not a member of the workspace: step 3 (organization first, then workspace). |
| "You do not have access" on Chat setup | Your workspace role is *Member*. Change it to *Admin* (step 3.3). |
| Chat is "not part of your plan" | The tenant plan lacks human chat: **Plan & support**. |
| No round button on the customer page | Open the browser console (F12). `must be served over https`: you are on an old cached loader (wait a minute or hard-reload). `could not start`: the widget is not built (step 0a) or the widget host is not up (`docker ps`, `platform-widget-host`). A `?key=` is needed on the page or the field filled. |
| Message box says "Chat is not available from this site" | The page's origin is not in the site's allowed origins. For this test page it must be exactly `http://chat-sim.platform.localhost`. |
| "Sign-in required" | The site does not allow anonymous visitors. Edit the site and switch **Allow anonymous visitors** on. |
| No offer card on the agent's page | The agent must be **Online**, enrolled, switched on for the site's inbox (**Chat setup → Agents**), below its capacity, and the Inbox page must be open. A chat that nobody took waits under *Waiting for an agent*. |
| Messages arrive only after several seconds | The live connection is not up. Check `docker ps` for `platform-centrifugo` and the console for a WebSocket error. Chat still works by polling. |
| `502` from a `*.platform.localhost` address | The service behind it is not up yet (core takes a minute) or the dashboard window was closed. |
| Everything is odd after a pull | Rebuild the widget (step 0a), `docker compose up -d --build app` in the changed service, restart the dashboard. |

## Stop everything

```powershell
# the dashboard window: Ctrl+C
cd E:\AGENTICAI-SUPPORT-PLATFORM\BE\platform-bff;  docker compose stop app
cd ..\platform-core;                                docker compose stop app
cd ..\..\INFRA\platform-infra
docker compose --profile chat-sim stop chat-sim widget-host
bash scripts/down-local.sh
```

Never add `-v` to a `down`: it deletes the database.
