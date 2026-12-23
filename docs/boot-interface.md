# Boot interface references

A visit starts with a short TuxOS splash and then the desktop, as a guest. Visitors who have used an account
in this browser, or are signed in, get their login screen instead. An unreadable guest save also stops at the
login screen, where its recovery options are. The boot menu below appears after Restart or power-on, or by pressing
Escape during the splash.

The boot UI follows text-mode interfaces, with no dashboard cards, explanatory
hero sections, rounded controls or outer focus rectangles.

- GRUB and Advanced options use a full-screen black console, a single bordered
  entry area, inverted selection, and a text help area. Arrow keys, Home/End,
  Enter and Escape navigate. `e` opens the boot-entry preview; `c` opens the limited
  GRUB command-line simulation. See the [GNU GRUB interface documentation](https://www.gnu.org/software/grub/manual/grub/html_node/Interface.html).
- The memory-test screen follows the [official Memtest86+ screenshots](https://memtest.org/):
  blue background, hardware/test columns, text progress counters and a footer key
  strip. Space pauses, F2 restarts the pass, Escape exits. Passes repeat; reduced
  motion initially shows a completed, paused pass. Displayed memory is a test
  fixture, and hardware readings are left unavailable. No physical RAM is tested.
- Recovery uses an Ubuntu-style terminal dialog with a gray panel, red selection
  and the usual recovery choices. The [Ubuntu recovery documentation](https://wiki.ubuntu.com/RecoveryMode)
  describes reaching this menu from Advanced options. Choices open text-mode
  previews; only Resume continues the existing TuxOS boot. No disk repair,
  package changes or networking changes are performed by this UI.
- Firmware setup leaves a normal GRUB environment. Here it displays a text-mode
  browser limitation message and returns to GRUB; it does not impersonate a
  vendor's firmware or alter the machine's settings.

All boot screens use the existing `--font-mono` stack (JetBrains Mono, Ubuntu Mono,
then the system monospace font), matching the cleaner original GRUB lettering.
The shared console type is 16px with a 1.5 line height, matching the reference's
smaller lettering without doubling the font on large screens. The text-mode
layouts, colors and controls remain unchanged. Narrow
screens can scroll the diagnostic console horizontally rather than changing it
into cards.

These are browser simulations of boot interfaces. Entry edits are previews and
are discarded on exit; the real Linux Lab remains a separate application.
