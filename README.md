# Dragon Overlay

A free stream overlay and control panel for OBS and Twitch. No plugin to compile, no extra service to sign up for.

- One-click effects, banners and custom messages, with sounds
- Nameplate, on-screen chat, webcam frame and follower goal
- Starting Soon, Be Right Back and Ending screens
- Follow, sub, gift and raid alerts
- Chat commands: `!gg` `!hype` `!confetti` `!coins` `!fireworks`
- Twitch chat and mod actions inside OBS

Needs OBS 28 or newer.

![Overlay with nameplate, goal bar, chat and webcam frame](screenshots/overlay.png)

![Starting Soon screen](screenshots/starting-soon.png)

| Effects | Stream | Chat and mod tools |
|---|---|---|
| ![Effects tab](screenshots/panel-effects.png) | ![Stream tab](screenshots/panel-stream.png) | ![Chat tab](screenshots/panel-chat.png) |

*Screenshots use sample names and messages.*

## Setup

1. Download this folder and keep it somewhere permanent.
2. In OBS, open **Tools > WebSocket Server Settings**, tick **Enable WebSocket server**, keep authentication on, then click **Show Connect Info**.
3. Copy `config.example.js`, name the copy `config.js`, and fill in the password, your channel and your name. Windows may hide file extensions, so check the name is not `config.js.txt`.
4. **Overlay:** add a **Browser** source, tick **Local file**, choose `overlay.html`, set it to your canvas size (usually 1920 x 1080), and tick **Control audio via OBS**. Put it at the top of your sources.
5. **Panel:** open **Docks > Custom Browser Docks** and add `file:///C:/path/to/dragon-overlay/panel.html` with your own path.

The panel should say **Connected to OBS**.

## Mod tools and alerts (optional)

1. At https://dev.twitch.tv/console/apps, register an application. Twitch requires two-factor authentication.
2. Use any unique name without "Twitch" in it, redirect URL `https://localhost`, category **Chat Bot**, client type **Public**.
3. Put its **Client ID** in `config.js` or in the panel's Chat tab, then click **Sign in to Twitch** and approve the code. Do this off stream.

Keep the panel dock loaded for alerts to work. Sub alerts need Affiliate or Partner status.

## Good to know

- The stream screens **do not mute your mic or game audio**.
- The webcam frame is off by default. Set its position in `config.js`.
- Chat is shown on stream with links and `!commands` filtered out. This is not a full moderation filter.
- Your Twitch sign-in is stored by OBS on your computer. **Sign out** on the Chat tab removes it.
- After editing files, refresh the overlay source and restart OBS to reload the panel.

This project is not affiliated with Twitch or OBS.

## Support

Dragon Overlay is free. If it makes your stream more fun, you can [buy me a coffee on Ko-fi](https://ko-fi.com/dragonexadon).
