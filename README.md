# Park buddies

Towelie, PC Principal or Randy Marsh joins your Claude Code prompt. Each buddy has a raster portrait, six idle captions and six working captions. When a quip clears, the short caption changes. Between turns Towelie’s portrait occasionally gives way to a flicking lighter and Randy’s to a foaming beer. PC Principal dances, shouts and peeks over the sunglasses. The built-in buddy gets its space back when you run `/park off`.

![Towelie](assets/towelie.png) ![PC Principal](assets/pc-principal.png) ![Randy Marsh](assets/randy.png)

## Install

Use Claude Code with function hooks and inline images. You need read access to the private repository and GitHub authentication set up for Git.

At the Claude Code prompt, run the following command. Confirm the marketplace with `y`, choose user scope for all projects, and leave the optional fallback settings blank to use Haiku alone.

```text
/plugin install park-buddies --marketplace execution-associates/park-buddies
```

Or run this from the shell.

```sh
claude plugin install park-buddies --marketplace execution-associates/park-buddies --scope user
```

Start Claude and use `/park pc` to select PC Principal. Automatic dances are on by default. `/park still` pauses automatic movement and `/park auto` resumes it.

## Try a local checkout

From the directory containing this mod, pick a command.

```sh
claude --plugin-dir ./park-buddies
SOUTH_PARK_BUDDY=pc claude --plugin-dir ./park-buddies
SOUTH_PARK_BUDDY=randy claude --plugin-dir ./park-buddies
```

`--plugin-dir` also takes the absolute path of the folder or zip. Use `/tui fullscreen` if needed. Lasso, Ghostty and kitty can display the portraits. In narrow terminals the buddy sits above the prompt. Desktop and terminals without inline graphics have a text label. Claude may hide the slot during menus, questions and collapsed layouts.

## Saved preferences

The first launch defaults to Towelie. Choosing a buddy or changing visibility, mute or motion saves that choice to `~/config/park-buddies/preferences.json`. New sessions start with the saved settings. A `SOUTH_PARK_BUDDY` launch override applies to that shell alone. Already open shells keep their own choices. `/clear` keeps those choices and clears the current joke, animation and task context.

```json
{
  "buddy": "pc",
  "hidden": false,
  "muted": false,
  "still": false
}
```

## Quick controls

| Command | Action |
| --- | --- |
| `/park` | Cycle through the three buddies or restore the hidden buddy. |
| `/park towelie`, `/park pc`, `/park randy` | Pick a character. The spelling `towlie` also works. |
| `/park say` | Get a line about recent activity, even while muted. When the bubble clears, the short caption changes. |
| `/park react` | Preview the current buddy’s reaction. |
| `/park dance`, `/park pose` | Play the dance or hold the mic pose. `/park pc` restores the portrait. |
| `/park look`, `/park yell` | Try PC Principal’s expressions. |
| `/park still`, `/park auto` | Stop or resume automatic motion. |
| `/park mute`, `/park unmute` | Silence or resume automatic speech. |
| `/park off`, `/park on` | Hide or show the buddy. |
| `/park provider` | See the dialogue route and the source of the latest line. |
| `/park models`, `/park model <ID or number>` | Retrieve the provider catalog or set the refusal fallback for this session. |
| `/park local`, `/park haiku` | Explicitly opt into bundled lines or return to generated dialogue. |

## How dialogue works

Each spontaneous line starts with a small standalone request to Claude Code’s `haiku` model. This counts toward model usage. The mod classifies the active task locally using a fixed vocabulary and keeps the last six groups of actions and their counts. It sends only the character instructions, a comic angle, and those activity labels and counts. It does not attach conversation history, source code, raw prompts, filenames or tool output. The response appears as a speech bubble for 8.5 seconds. Automatic requests have a randomized 22 to 45 second cooldown. A completed turn can trigger one delayed remark. Idle movement alone never requests a line.

If Haiku explicitly declines and you have configured a fallback, the mod sends the same limited context to that provider. Empty replies, timeouts, invalid replies and repeated lines stay quiet. The mod recognizes an explicit decline field or a written refusal. Claude Code’s completion API does not expose a separate refusal stop reason. `/park local` disables generation and uses a bundled set of lines instead.

## Optional fallback

Use an OpenAI-compatible API root that serves `GET /models` and `POST /chat/completions` relative to the root. Include the version path in the base URL if needed. Use HTTPS except on loopback. The catalog is fetched with `/park models` or on the first explicit refusal. `/park model 2` selects the second listed ID for the session. Only IDs in the catalog are eligible.

The mod checks these sources in order. Each supplies its own base URL and key together.

1. The plugin’s `baseUrl`, `apiKey` and `model` options. The key field is marked sensitive for Claude Code’s secure storage. The `voice` option defaults to `haiku` and also accepts `local`.
2. The launch environment variables `PARK_BUDDIES_BASE_URL`, `PARK_BUDDIES_API_KEY` and `PARK_BUDDIES_MODEL`.
3. Your own `~/config/park-buddies/provider.json` file.

```json
{
  "baseUrl": "https://api.example.com/v1",
  "model": "model-id-from-the-catalog",
  "apiKey": "op://vault/item/field"
}
```

`apiKey` accepts either a 1Password reference or the raw key without a `Bearer` prefix. A reference requires `op` and curl 8.3 or newer. `op run` resolves it only for the curl process. A raw key is stored in plaintext in this file. Keep the directory private and restrict `provider.json` to its owner with `chmod 600 ~/config/park-buddies/provider.json`. Keep API keys out of the prompt, chat and version control. Restart Claude to apply changes to a user file or environment variables.

## Verification and sources

```sh
claude plugin validate --strict ./park-buddies
claude plugin test ./park-buddies
```

The tests use simulated models and clocks. This unofficial local fan mod uses generated portraits for Towelie and PC Principal, a crop of [RandyMarsh.png](https://en.wikipedia.org/wiki/File:RandyMarsh.png) for Randy, and 129 isolated poses from the supplied [dance clip](https://www.youtube.com/watch?v=hT43hef5-2g&t=8s). The still mic pose matches frame 239 at 30 fps. All artwork plays from local files. South Park and its characters belong to their respective rights holders.
