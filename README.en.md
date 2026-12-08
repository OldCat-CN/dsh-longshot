<h1 align="center">Long screenshot · dsh-longshot</h1>

<p align="center">Pick conversation rows in DSH and render them into one tall, sharp PNG you can save or copy.</p>

<p align="center">
  <a href="README.md">简体中文</a> · English
</p>

---

A DeepSeek Harness (DSH) plugin that stitches selected conversation rows into one tall PNG. Copy it to the clipboard, save it into the session working directory, or export it with a save dialog.

- **Pick what matters**: user messages, assistant replies, tool calls and process rows are selectable individually and joined in conversation order (never click order), with a visible order number.
- **Select all in one click**: `全选` / `清空` handle the currently visible rows.
- **What you see is what you get**: the image is exactly as wide as the chat content column, so line wrapping matches the app and nothing is clipped on the right.
- **Three ways to keep it**: copy to clipboard, save to the working directory, or save as; the dialog reports success and closes on its own.
- **Palette of your choice**: follow the DSH theme, or force light / dark. When the target palette differs from the live theme, text, surfaces and borders are converted so a dark session still yields a readable light image.
- **Sharp output**: rendered at the screen's device pixel ratio (1x / 1.5x / 2x), so corner radii, strokes and glyphs keep the same relative size as on screen.
- **Speaks your language**: plugin copy follows the active DSH language (Chinese, English, Japanese).

## Usage

### 1. Entry point

Click **长截图** under the composer; the conversation enters selection mode.

![Entry button](docs/ui-entry.png)

### 2. Choose what to capture

Click the rows you want: each selected row gets a dashed outline and an order badge. Click again to deselect, or use `全选` / `清空`. The toolbar shows the current count.

![Selection mode](docs/ui-select.png)

### 3. Generate and keep it

Click `生成截图` to render; the preview shows the image and its pixel size, then choose how to keep it:

- **Copy to clipboard** — paste the PNG into a chat or document.
- **Save to working directory** — writes into the session folder without a dialog.
- **Save as** — the system save dialog (a browser download in the Web GUI).

![Preview dialog](docs/ui-preview.png)

After a successful copy or save the preview closes automatically; failures stay in the dialog with their reason.

## Settings

**Settings → Long screenshot** holds the palette:

| Option | Behaviour |
|---|---|
| Follow DSH theme | Use the palette active when the screenshot is taken. |
| Light | Always paint the light palette. |
| Dark | Always paint the dark palette. |

The choice is stored in this browser profile and applies to the next capture; the page shows a light/dark preview chip. When the target palette differs from the live theme, every colour read from the page is converted to the target scheme.

## Output

`<session working directory>/.dsh-screenshots/dsh-conversation-<YYYYMMDD-HHmmss>.png`

The directory is created on first use, existing files are never overwritten (a `-2` suffix is added instead), and the dialog shows the absolute path. The host accepts only `image/png` up to 25 MB and publishes each file atomically.

## Limits

- Only selected rows are captured; the per-turn action row is excluded.
- The files produced by a turn can be captured on their own: select the tail row and the action icons are left out automatically.
- Folded process content is not expanded automatically — expand it first.
- Images inside rows are embedded when readable, otherwise a placeholder is drawn.
- Very long selections are scaled down to stay within 16384 px and 80 megapixels.
- The image is exactly as wide as the chat content column.
- Saving only uses the local `POST /api/dsh-longshot/save` route; nothing leaves this machine.

## Preview

![Dark palette sample](docs/sample-dark.png)

<sub>Dark palette: two selected rows, image width matches the chat column, rendered at 2x pixel density</sub>

![Light palette sample](docs/sample-light.png)

<sub>Light palette: the same content forced to light — text, surfaces, borders and the code block are converted</sub>

---

## Uninstall

Remove the bundle from **Plugins**. Files already saved under `.dsh-screenshots/` stay in place.
