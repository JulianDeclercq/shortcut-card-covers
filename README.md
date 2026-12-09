# Shortcut card covers

A userscript that shows a story's image on its card in [Shortcut](https://shortcut.com) boards, right under the title.

Shortcut has no card covers of its own. This adds them in your browser: put an image in a story's description and it appears on the card.

Unofficial. Not affiliated with or supported by Shortcut.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser.
2. In Chrome, open Tampermonkey's extension details and turn on **Allow user scripts**. Without it the script does not run.
3. Open **[shortcut-card-covers.user.js](https://raw.githubusercontent.com/JulianDeclercq/shortcut-card-covers/main/shortcut-card-covers.user.js)** and click **Install**.
4. Reload Shortcut.

Tampermonkey picks up new versions on its own.

## Which image is shown

- The first image in the story's description.
- If the description has none, the first attached image file.
- Images in comments are not used.

To choose the cover, put that image first in the description.

## How it works

- For every card on the page, it looks up the story through Shortcut's own API, using your logged-in session. No API token is needed and nothing is sent anywhere else.
- Covers are drawn with CSS only. Shortcut's card markup is not modified.
- A story is looked up again every 2 minutes, and right after you close it.

## Limits

- It only works in a browser with the script installed. Teammates without it see plain cards, and it does nothing in the mobile apps.
- It relies on Shortcut's private API and card markup, so a Shortcut release can break it. Please [open an issue](https://github.com/JulianDeclercq/shortcut-card-covers/issues) if it does.
- Each card costs one request. It has not been tested on boards with hundreds of cards.

## Settings

Three constants at the top of the script:

| Constant | Default | Meaning |
| --- | --- | --- |
| `TTL_MS` | 2 minutes | How long a cover is kept before the story is looked up again |
| `MAX_HEIGHT` | 160 | Tallest a cover may get, in px |
| `PARALLEL` | 4 | Story lookups running at the same time |

## License

[MIT](LICENSE)
