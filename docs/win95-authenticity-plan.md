# Windows 95 authenticity plan

Review baseline — main at `72382eb`, after the reading improvements. This updates the priorities in [the earlier fidelity review](windows-95-fidelity-review.md). The goal is a convincing Windows 95 desktop that still works well as a blog.

## What I checked

I opened the [live desktop](https://michael-mckenna.com/) in a fresh Chrome profile at 1280 × 720. I opened Start and Programs, launched Posts, opened [an article](https://michael-mckenna.com/blog/azureblob-file-devops-copy-info-authentication-failed/), and checked the article and Start at 375 × 667. I also checked Find, Run, the title icon, a taskbar button and a deliberately delayed Posts request. The phone check used a resized browser viewport. I did not test physical touch hardware, other browsers or a reference Windows 95 installation.

Keep the default colours, compact bevels, solid title bars, Explorer tree, segmented reading meter, Find tabs and existing icon artwork. Keep readable article typography, Focus mode, mobile touch targets, canonical article URLs and ordinary browser behaviour inside content. Use the original desktop style as a visual direction. The timing suggestions below are starting points for testing.

## 1. Give each window a system menu

**First pull request · medium effort**

Clicking the Posts title icon produced no menu. Right-clicking its taskbar button opened Cascade, Tile and Undo Arrange. The target window was missing from the choices.

- Make the title icon a labelled button. Open the same menu from that button, a title-bar right-click or the corresponding taskbar button's context menu. Keep global arrangement commands in the context menu for unused taskbar space.
- Offer Restore, Move, Size, Minimise, Maximise and Close, separated into groups. Use the site's existing spelling in the interface. Disable commands according to the target's state and capabilities. Double-clicking the icon closes the window. Double-clicking the title text continues to toggle maximise.
- For Move and Size, use arrow keys, Enter to commit and Escape to cancel. Keep the title bar reachable. Reuse the existing bounds, focus, close and minimise logic. Avoid intercepting operating-system shortcuts.
- Extend `window-titlebar.html`, `win95/context-menu.mjs` and the taskbar handlers in `win95.mjs`. Route commands by window instance ID. The current taskbar renderer replaces its buttons, so restore focus by ID after a redraw.
- **Pass when** two copies of one article can be managed independently. Opening and dismissing a menu on an inactive taskbar button leaves the active URL and focus intact. Restoring a minimised window respects its last size. A keyboard user can reach and dismiss the menu.

Command reference — [Microsoft's system menu overview](https://learn.microsoft.com/en-us/windows/win32/winauto/menu-bar) and [window operations](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features).

## 2. Make menu labels and controls behave consistently

**Second pull request · medium effort**

Explorer showed four disabled headings alongside View. Start displayed underlined letters, but pressing R while it was open did not open Run. The article toolbar also underlines the first character of its size and percentage controls.

- Implement File with Open, Open in New Window and Close. Give Edit a Copy Link action for shareable selections. Reuse the same command definitions as right-click. Give Help a short keyboard guide. Hide Tools until it contains a useful command.
- Use explicit, unique access keys within each open menu. Keep them inactive while typing, reading or using browser shortcuts. Remove automatic first-letter underlines from controls without a matching key. Give the reader's size and print controls a compact toolbar treatment.
- Add a short pointer-only delay when switching Start submenus. Test 200 ms initially. Moving diagonally towards a submenu should keep it open. Click, keyboard and touch should remain immediate.
- Replace the text star in Start with a small original pixel icon aligned with the other icons. Keep the larger touch controls on phones. Review the OS-native select arrow in Find alongside Display Properties, preserving native keyboard and touch interaction.
- **Pass when** Start → R opens Run, Escape steps out one level at a time, and menus never swallow typing in Find, Run or the editor. File and Edit match the available context actions.

## 3. Show useful feedback during real waits

**Third pull request · small effort**

While I held the Posts request for 400 ms, its cursor remained the default arrow and no element reported a busy state. Find already has a loading message.

- Track pending work per launcher or window around fragment loading and search. Set aria-busy immediately. After about 150 ms show a progress cursor and a concise status such as “Opening Posts…”. Clear on success, failure and superseded navigation.
- Keep cached opens instant. Retain the text cursor, resize cursors and normal link behaviour in articles. Give failed loads a retry or direct-link option where the existing navigation fallback cannot recover.
- **Pass when** cached requests never flash an hourglass, two concurrent requests finish independently, and closing a loading window leaves no stuck indicator.

## 4. Add restrained window motion

**Fourth pull request · medium effort**

Minimise and restore currently switch state immediately. Add a brief stepped title-bar outline between a window and its own taskbar button. Start at 120–160 ms. Measure both endpoints before rebuilding the taskbar. Use a non-interactive overlay and update the real window state immediately. Cancel a prior animation on repeated input.

Respect reduced motion and skip the effect in compact mode, Focus mode and print. Add a local Effects preference to Display Properties. **Pass when** rapid minimise and restore never lose focus, delay navigation, leave a stray outline or change the saved window bounds.

## 5. Give the tray speaker a purpose

**Fifth pull request · small to medium effort**

The speaker is a static muted image. Make it a keyboard-accessible mute control backed by a local sound preference. Default to silent. After explicit activation, offer a quiet original error cue for the floppy dialog and an optional confirmation cue for simulated shutdown. Include a test button and volume control. Keep visible feedback for every event.

Avoid sounds on page load, ordinary navigation and reading. Use original non-musical effects with no uploads or external sound files. **Pass when** first visits are silent, mute persists across reloads, and unavailable audio never blocks a command.

## Release checks

Run `./scripts/verify-site.sh` for each change. Exercise a fresh visit and a restored desktop, two Explorer instances, duplicated articles, and a direct article visit. Check Chrome, Firefox and Safari with keyboard and pointer, plus a narrow touch layout. Verify default and alternate colours, reduced motion, Focus mode, browser Back and printing. Keep each change independently releasable.

Defer boot sequences, forced startup sounds, wallpaper, custom file imports and extra desktop applications. None is needed for the interactions above.
