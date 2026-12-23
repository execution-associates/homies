# Homies

Pick one of eleven companions for the Claude Code prompt. Each has a raster portrait, a voice, six idle captions, six working captions and a short animated reaction. Your homie can comment on what just happened, from a failed test to a successful retry.

## Install

This marketplace is private. You need access to `execution-associates/homies` and GitHub authentication set up for Git. Run this in Claude Code, confirm the marketplace with `y`, and select user scope to enable it across projects. The optional fallback fields can stay blank.

```text
/plugin install homies --marketplace execution-associates/homies
```

Or install from the shell.

```sh
claude plugin install homies --marketplace execution-associates/homies --scope user
```

Start Claude and run `/homies list`. Pick a name or number, for example `/homies squidward` or `/homies 8`. `/homies` cycles the roster. `/homies random` always picks someone different. The built-in companion is hidden while a homie is active. `/homies off` restores it.

## Roster

| | Homie | Pick | Reaction |
| --- | --- | --- | --- |
| ![Towelie](assets/towelie.png) | Towelie | `/homies towelie` | Blinks, glances around and starts talking. |
| ![PC Principal](assets/pc-principal.png) | PC Principal | `/homies pc` | Looks both ways, shouts and, rarely, dances. |
| ![Randy](assets/randy.png) | Randy Marsh | `/homies randy` | Glances around, shouts twice and occasionally turns up with his wheelbarrow. |
| ![Rick](assets/rick.png) | Rick Sanchez | `/homies rick` | Interrupts a smirk with a quick rant. |
| ![Morty](assets/morty.png) | Morty Smith | `/homies morty` | Stammers and opens wide in alarm. |
| ![Sahur](assets/sahur.png) | Tung Tung Tung Sahur | `/homies sahur` | Looks both ways and calls out in three beats. |
| ![SpongeBob](assets/spongebob.png) | SpongeBob | `/homies spongebob` | Laughs and ends on a grin. |
| ![Squidward](assets/squidward.png) | Squidward | `/homies squidward` | Pauses mid-complaint before yelling. |
| ![Plankton](assets/plankton.png) | Plankton | `/homies plankton` | Blinks, glances sideways and laughs. |
| ![Patrick](assets/patrick.png) | Patrick Star | `/homies patrick` | Looks both ways and laughs. |
| ![Gary](assets/gary.png) | Gary | `/homies gary` | Raises the eyestalks, then gives a sleepy blink. |

The ten expressive portraits blink or glance around while idle and react when a quip appears. `/homies react` previews all six expressions for the selected portrait, even in still mode. Each short animation returns to the original portrait. All artwork plays locally, without audio.

Randy’s rare idle cameo includes adult cartoon humor. Use `/homies still` to prevent surprise appearances without disabling manual reactions.

`tum`, `tung`, `snail`, `towlie`, full names and roster numbers work too. `/park` and `/portal` are aliases of `/homies`.

## Controls

| Command | Effect |
| --- | --- |
| `/homies react` | Preview the current reaction. |
| `/homies say` | Ask for a fresh remark about the current activity, even while muted. |
| `/homies still` and `/homies auto` | Pause or resume spontaneous motion. |
| `/homies mute` and `/homies unmute` | Silence or resume automatic speech. |
| `/homies off` and `/homies on` | Hide or show the homie. |
| `/homies pc-dance` and `/homies pose` | Play PC Principal’s dance or hold the mic pose. `/homies pc` returns to his resting pose. |
| `/homies look` and `/homies yell` | Preview the other PC Principal expressions. |
| `/homies provider` | Show the dialogue route and last reply source. |
| `/homies models` and `/homies model <ID or number>` | Fetch the fallback catalog and select an entry for the session. |
| `/homies local` and `/homies haiku` | Use bundled lines or return to generated dialogue. |

Use Claude Code with function hooks, `/tui fullscreen`, and a terminal with inline graphics such as Lasso, Ghostty or kitty. A narrow terminal shows the homie above the prompt. Terminals without image support use a text label. In the Claude apps, the portrait, name and lines stand above the message box. Reactions animate only in the terminal. A cloud session needs the plugin installed in it. Claude can temporarily hide the homie in menus, questions or collapsed layouts.

## Preferences

First launch defaults to Towelie. Choosing a homie or changing visibility, mute or motion saves that preference in `~/config/homies/preferences.json`. Every session on the machine shares it, and running ones follow a change within about a second. `/clear` keeps the selection and clears the previous conversation’s activity, quip and animation. Launch with `HOMIES_CHARACTER=gary claude` for a one-shell override. That shell ignores changes from other sessions until you pick a different homie in it.

```json
{
  "buddy": "gary",
  "hidden": false,
  "muted": false,
  "still": false
}
```

## Dialogue and privacy

By default the plugin asks Claude Code’s built-in Haiku model for an occasional remark. This uses model quota. Haiku sees the **last two messages** in the main conversation, in order, up to 4,000 characters each. While Claude works, that can be the previous reply and your new request. Once Claude answers, it’s your request and the reply. Anything you paste into those messages can be included. Homies doesn’t attach the rest of the transcript, slash commands, subagent messages, tool calls or tool results.

The message window lives in memory only. `/clear`, switching sessions and `/homies local` discard it. Local mode doesn’t collect message text. The optional external fallback receives only the character instructions, a joke angle and locally classified task and activity labels, never the messages themselves.

The bubble lasts 8.5 seconds, then the short caption changes. Automatic requests have a randomized 22 to 45 second cooldown. A completed turn can prompt one delayed remark. Idle movement uses no model calls. `/homies local` uses bundled lines alone for the session.

If Haiku explicitly declines, an optional provider can receive the same limited context. The mod recognizes a structured decline or written refusal because the completion API provides no separate refusal stop reason. Empty, malformed, duplicate and timed-out replies stay quiet.

## Optional fallback

Use an OpenAI-compatible API root serving `GET /models` and `POST /chat/completions`. Include the version path where needed. Use HTTPS except on loopback. `/homies models` fetches the available IDs. The first refusal can also load this list. Only listed IDs are eligible.

The plugin checks these sources in order and keeps each endpoint paired with its own credential.

1. Plugin options `baseUrl`, `apiKey` and `model`. The key is marked sensitive for Claude Code’s secure storage. Set `voice` to `haiku` or `local`.
2. Launch variables `HOMIES_BASE_URL`, `HOMIES_API_KEY` and `HOMIES_MODEL`.
3. Your private `~/config/homies/provider.json`.

```json
{
  "baseUrl": "https://api.example.com/v1",
  "model": "model-id-from-the-catalog",
  "apiKey": "op://vault/item/field"
}
```

`apiKey` accepts a 1Password reference or the raw key without a `Bearer` prefix. References need `op` and curl 8.3 or newer. `op run` resolves the key for curl alone. A raw key in JSON is plaintext. Keep the directory private, protect the file with `chmod 600 ~/config/homies/provider.json` and keep it out of version control. Restart Claude after editing the file.

## Local development

Run these commands from the repository root. The tests use mock clocks and model responses. No build step is required.

```sh
claude plugin validate --strict --profile directory .
claude plugin test .
HOMIES_CHARACTER=sahur claude --plugin-dir .
```

Each entry in `hooks/characters/` contains the homie’s personality, captions, example, local dialogue and art credit. The `assets/` folder holds the raster portraits and PNG sequences. This is an unofficial fan project. See [artwork credits](CREDITS.md).
