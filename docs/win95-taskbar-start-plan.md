# Windows 95 taskbar and Start menu plan

Use the English Windows 95 desktop as shipped in 1995 as the reference. Exclude the later Internet Explorer Desktop Update, Quick Launch and Windows 98 conventions. Preserve the blog’s content, real links, keyboard access and compact touch layout. This is a plan for the desktop theme. Use Windows 95 as the reference for appearance and interaction. Choose menu entries around what readers do on the blog.

## What already works

Keep the raised Start button, vertical Windows 95 branding, one button per open non-modal window, sunken stippled active button, and separate window system menus. The local preview confirmed that right-clicking a task button offers commands for that window and right-clicking empty space offers layout commands. Keep Arrange off the bar. Keep Run, Shut Down and the existing F3 shortcut.

## 1. Fix interaction gaps first

| Area | Evidence from the theme | Change and acceptance check |
| --- | --- | --- |
| Start keyboard entry | In the preview, clicking Start and pressing Down left focus on Start. The click handler only focuses Programs for keyboard activation. Ctrl+Esc has no Start handler. | Let Down enter the open menu from Start. Support Ctrl+Esc when delivered to the page, without taking over text editing or modal dialogs. Test arrows, letter keys and Escape from two levels deep. Closing the root returns focus to Start. [Microsoft’s 1995 guide][guide] |
| Find | Hover showed Files or Folders…, but clicking the arrow-bearing Find row launched the dialog immediately. Find has its own hover CSS and bypasses the other submenu controls. | Use the common submenu code. Hover, click, Right and the F mnemonic should expose the child. Only activating Files or Folders… or pressing F3 launches search. Left or Escape closes one level. Verify the parent stays highlighted while crossing into the flyout. [Microsoft KB 135056][find] |
| Empty taskbar | The four current entries are Cascade Windows, both tile directions and a generic Undo Arrange. Windows 95 also offered Minimize All and named the undo action. | Use Cascade, Tile Horizontally, Tile Vertically and Minimize All Windows. Show the applicable Undo Cascade, Undo Tile or Undo Minimize All after success. Add Properties when step 3 is ready. Keep the per-window menu separate. [Microsoft’s taskbar examples][guide] and [PC World, January 1996][pcworld] |
| Crowded taskbar | Buttons size to content between 120 and 230 px. The preview showed uneven widths and a clipped article name. The scrolling strip hides its scrollbar. Windows 95 resized buttons as tasks accumulated. | Give buttons a common preferred width and let them shrink together. Preserve icons, show full clipped titles on hover and focus, and keep the selected task visible. Test 1, 5 and 12 windows with long titles. [Microsoft’s taskbar overview][guide] |
| Clock | A single click opens Date/Time. The date is in the accessible name but there is no visible date tooltip. | Show the full date on hover and keyboard focus. Double-click opens Date/Time on desktop. Keep Enter, Space and one tap on touch. Preserve New Zealand time and identify it in the tooltip. [Microsoft KB 199161][clock] |

**Implementation detail for Minimize All.** The current undo path searches only visible, movable windows. A minimized window disappears from that set. Save the affected window IDs, state, bounds, stacking order and active ID before the command. Select windows by minimize capability independently of move capability. Restore by ID, skip closed windows, leave previously minimized and newly opened windows alone, then update focus and URL once. Check a maximized window, a fixed-size window, a pre-minimized window and a window closed before undo.

## 2. Keep the blog’s Start menu and refine how it works

Keep the existing top-level order. A first-time visitor should be able to find the latest writing immediately. A returning reader should be able to reopen a favourite without going through Programs. The original [Documents menu][guide] inspires Recently read, while the blog also needs discovery and saved articles.

| Start menu, in order | Reader experience |
| --- | --- |
| Programs ▸ | Keep Windows Explorer, The Internet and the existing site sections, including Posts, Books and Photos. |
| Recent Articles ▸ | Keep Recently read and Latest published as separate groups in one flyout. Show the latest posts even on a first visit. Hide empty groups and avoid duplicate links. |
| Favourites ▸ | Keep the star and direct access to saved articles. Preserve existing saves and the empty-state hint explaining how to add a favourite. |
| Categories ▸ | Browse by topic, then choose an article from the next flyout. |
| Settings ▸ | Keep Display… directly accessible. Add Taskbar… when its settings work. |
| Find ▸ | Keep the familiar Files or Folders… command and make it easy to search article titles and content. |
| about_me.exe | Keep the author introduction one click away on the main menu. |
| Run… | Keep the existing launcher. |
| Separator, then Shut Down… | Keep the site-only simulation and recovery path. |

**Visual treatment.** Keep the vertical Windows 95 rail, raised grey frame, dark blue selection, underlined access keys and aligned icon and arrow columns. Use large icons at the root and compact rows in flyouts. Give Favourites the same highlight and spacing as Programs. Keep long article titles on one line, with the full title available on hover and keyboard focus. Keep the parent highlighted while moving into a submenu.

**Acceptance checks.** Test a fresh profile and a returning reader with saved favourites. Open a recent post, save it, reload, reopen it through Favourites and remove it. Confirm the post still appears in Recently read. Check nested Categories with a mouse and arrow keys, Escape one level at a time, and touch navigation on a narrow screen. Verify unique access keys and preserve normal browser link actions.

## 3. Add taskbar settings and defer larger desktop work

1. Open the same Taskbar Properties dialog from Settings → Taskbar… and empty taskbar → Properties. Start with Show clock and Show small icons in Start menu. Implement Apply, OK and Cancel, persist choices locally and verify reload. Offer Clear reading history. Leave Favourites and Latest published intact. [Windows 95 taskbar training][properties] and [Microsoft KB 199161][clock]
2. Add Auto hide and Always on top only when window bounds and focus handling support them. Check edge reveal, keyboard entry, maximized windows, open menus and recovery after reload.
3. Treat edge docking and resizing as a separate project. Windows 95 supported both. The theme assumes a fixed 30 px bottom bar in window geometry, dialogs and flyout placement. Derive a shared usable desktop rectangle first. Test every edge, multiple rows and a return to the default bottom position. [Microsoft’s taskbar overview][guide]
4. Investigate Start’s own right-click menu separately. The theme excludes Start from global layout commands and supplies no Start-specific commands. Verify the original menu against a clean installation before choosing commands. Open and Explore would need a browsable Start Menu folder. Avoid placeholder actions.

## Verification and code map

- Before pixel adjustments, capture a clean 1995 desktop at the same scale. Compare the divider after Start, button proportions, rail, icon sizes, spacing, separators and pressed states. Exact pixel differences and hover delays remain unverified.
- Check desktop at 1024 × 768 and 1280 × 800, plus a narrow touch viewport. Try mouse-only, keyboard-only and switching between them. At high task counts ensure the empty-space menu is still reachable. Verify navigation, reload and browser Back after each batch.
- Update the menu markup in `blog/themes/win95/layouts/partials/taskbar.html`, history and flyouts in `assets/js/win95/start.mjs`, and window state, focus and clock bindings in `assets/js/win95.mjs` under the same theme. Review `10-desktop.css`, `45-find.css` and `50-responsive.css` together.
- Add history and undo tests under `scripts/tests`. Run `npm test` and a Hugo build after each batch. Verify focus, hit targets and flyouts in the browser.

[guide]: https://bitsavers.trailing-edge.com/pdf/microsoft/windows_95/Introducing_Microsoft_Windows_95_1995.pdf#page=47
[find]: https://legacyupdate.net/kb/article/135056/money-95-how-to-find-a-misplaced-money-data-file
[clock]: https://legacyupdate.net/kb/article/199161/unable-to-see-or-use-the-taskbar
[pcworld]: https://vintageapple.org/pcworld/pdf/PC_World_9601_January_1996.pdf#page=156
[properties]: https://settlement.org/downloads/linc/tech/software/Windows-5.pdf#page=12
