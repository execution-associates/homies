# Buddies

Pick one of eleven companions for the Claude Code prompt. Each has a raster portrait, a voice, six idle captions, six working captions and a short animated reaction. The buddy can comment on what just happened, from a failed test to a successful retry.

## Install

This marketplace is private. You need access to `execution-associates/buddies` and GitHub authentication set up for Git. Run this in Claude Code, confirm the marketplace with `y`, and select user scope to enable it across projects. The optional fallback fields can stay blank.

```text
/plugin install buddies --marketplace execution-associates/buddies
```

Or install from the shell.

```sh
claude plugin install buddies --marketplace execution-associates/buddies --scope user
```

Start Claude and run `/buddies list`. Pick a name or number, for example `/buddies squidward` or `/buddies 8`. `/buddies` cycles the roster. `/buddies random` always picks someone different. The built-in companion is hidden while a buddy is active. `/buddies off` restores it.

## Roster

| | Buddy | Pick | Reaction |
| --- | --- | --- | --- |
| ![Towelie](assets/towelie.png) | Towelie | `/buddies towelie` | Blinks, glances around and starts talking. |
| ![PC Principal](assets/pc-principal.png) | PC Principal | `/buddies pc` | Looks both ways, shouts and, rarely, dances. |
| ![Randy](assets/randy.png) | Randy Marsh | `/buddies randy` | Glances around and shouts twice. |
| ![Rick](assets/rick.png) | Rick Sanchez | `/buddies rick` | Interrupts a smirk with a quick rant. |
| ![Morty](assets/morty.png) | Morty Smith | `/buddies morty` | Stammers and opens wide in alarm. |
| ![Sahur](assets/sahur.png) | Tung Tung Tung Sahur | `/buddies sahur` | Looks both ways and calls out in three beats. |
| ![SpongeBob](assets/spongebob.png) | SpongeBob | `/buddies spongebob` | Laughs and ends on a grin. |
| ![Squidward](assets/squidward.png) | Squidward | `/buddies squidward` | Pauses mid-complaint before yelling. |
| ![Plankton](assets/plankton.png) | Plankton | `/buddies plankton` | Blinks, glances sideways and laughs. |
| ![Patrick](assets/patrick.png) | Patrick Star | `/buddies patrick` | Looks both ways and laughs. |
| ![Gary](assets/gary.png) | Gary | `/buddies gary` | Raises the eyestalks, then gives a sleepy blink. |

The ten expressive portraits blink or glance around while idle and react when a quip appears. `/buddies react` previews all six expressions for the selected portrait, even in still mode. Each short animation returns to the original portrait. All artwork plays locally, without audio.

`tum`, `tung`, `snail`, `towlie`, full names and roster numbers work too. `/park` and `/portal` are aliases of `/buddies`.

## Controls

| Command | Effect |
| --- | --- |
| `/buddies react` | Preview the current reaction. |
| `/buddies say` | Ask for a fresh remark about the current activity, even while muted. |
| `/buddies still` and `/buddies auto` | Pause or resume spontaneous motion. |
| `/buddies mute` and `/buddies unmute` | Silence or resume automatic speech. |
| `/buddies off` and `/buddies on` | Hide or show the buddy. |
| `/buddies dance` and `/buddies pose` | Play PC Principal’s dance or hold the mic pose. `/buddies pc` returns to his resting pose. |
| `/buddies look` and `/buddies yell` | Preview the other PC Principal expressions. |
| `/buddies provider` | Show the dialogue route and last reply source. |
| `/buddies models` and `/buddies model <ID or number>` | Fetch the fallback catalog and select an entry for the session. |
| `/buddies local` and `/buddies haiku` | Use bundled lines or return to generated dialogue. |

Use Claude Code with function hooks, `/tui fullscreen`, and a terminal with inline graphics such as Lasso, Ghostty or kitty. A narrow terminal shows the buddy above the prompt. Terminals without image support use a text label. In the Claude apps, the portrait, name and lines stand above the message box. Reactions animate only in the terminal. A cloud session needs the plugin installed in it. Claude can temporarily hide the buddy in menus, questions or collapsed layouts.

## Preferences

First launch defaults to Towelie. Choosing a buddy or changing visibility, mute or motion saves that preference in `~/config/buddies/preferences.json`. Every session on the machine shares it, and running ones follow a change within about a second. `/clear` keeps the selection and clears the previous conversation’s activity, quip and animation. Launch with `BUDDIES_CHARACTER=gary claude` for a one-shell override. That shell ignores changes from other sessions until you pick a different buddy in it.

```json
{
  "buddy": "gary",
  "hidden": false,
  "muted": false,
  "still": false
}
```

## Dialogue and privacy

By default the plugin asks Claude Code’s built-in Haiku model for an occasional remark. This uses model quota. The plugin classifies the task locally and sends the character instructions, a joke angle and a fixed vocabulary of activity labels and counts. The last six groups of actions provide context. Raw prompts, code, filenames, commands, conversation history and tool output stay out of these requests.

The bubble lasts 8.5 seconds, then the short caption changes. Automatic requests have a randomized 22 to 45 second cooldown. A completed turn can prompt one delayed remark. Idle movement uses no model calls. `/buddies local` uses bundled lines alone for the session.

If Haiku explicitly declines, an optional provider can receive the same limited context. The mod recognizes a structured decline or written refusal because the completion API provides no separate refusal stop reason. Empty, malformed, duplicate and timed-out replies stay quiet.

## Optional fallback

Use an OpenAI-compatible API root serving `GET /models` and `POST /chat/completions`. Include the version path where needed. Use HTTPS except on loopback. `/buddies models` fetches the available IDs. The first refusal can also load this list. Only listed IDs are eligible.

The plugin checks these sources in order and keeps each endpoint paired with its own credential.

1. Plugin options `baseUrl`, `apiKey` and `model`. The key is marked sensitive for Claude Code’s secure storage. Set `voice` to `haiku` or `local`.
2. Launch variables `BUDDIES_BASE_URL`, `BUDDIES_API_KEY` and `BUDDIES_MODEL`.
3. Your private `~/config/buddies/provider.json`.

```json
{
  "baseUrl": "https://api.example.com/v1",
  "model": "model-id-from-the-catalog",
  "apiKey": "op://vault/item/field"
}
```

`apiKey` accepts a 1Password reference or the raw key without a `Bearer` prefix. References need `op` and curl 8.3 or newer. `op run` resolves the key for curl alone. A raw key in JSON is plaintext. Keep the directory private, protect the file with `chmod 600 ~/config/buddies/provider.json` and keep it out of version control. Restart Claude after editing the file.

## Local development

Run these commands from the repository root. The tests use mock clocks and model responses. No build step is required.

```sh
claude plugin validate --strict --profile directory .
claude plugin test .
BUDDIES_CHARACTER=sahur claude --plugin-dir .
```

Each entry in `hooks/characters/` contains the buddy’s personality, captions, example, local dialogue and art credit. The `assets/` folder holds the raster portraits and PNG sequences. This is an unofficial fan project. See [artwork credits](CREDITS.md).
