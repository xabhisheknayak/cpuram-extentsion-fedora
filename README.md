# CPU & RAM Monitor (GNOME Shell Extension)

A lightweight GNOME Shell extension that displays live `CPU XX%  RAM YY%` usage in the GNOME Top Bar or Dash to Panel.

## Requirements

- GNOME Shell **45 – 51** (works on Fedora, Ubuntu, Arch, etc.)
- `gnome-extensions` CLI (usually included with GNOME Shell)
- Compatible with the default GNOME Top Bar and **Dash to Panel**

## Installation

### Option 1: Symlink from source (recommended for development)

1. Clone the repository and enter the directory:
   ```bash
   git clone <your-repo-url>
   cd cpu-ram-monitor@local
   ```

2. Symlink the folder into your local GNOME Shell extensions directory:
   ```bash
   mkdir -p ~/.local/share/gnome-shell/extensions
   ln -s "$(pwd)" ~/.local/share/gnome-shell/extensions/cpu-ram-monitor@local
   ```

3. Reload GNOME Shell so it detects the new extension:
   - **Wayland:** Log out and log back in.
   - **X11:** Press `Alt + F2`, type `r`, and press `Enter`.

4. Enable the extension:
   ```bash
   gnome-extensions enable cpu-ram-monitor@local
   ```

### Option 2: Pack and install as a bundle

1. Clone the repository and build the `.zip` package:
   ```bash
   git clone <your-repo-url>
   cd cpu-ram-monitor@local
   gnome-extensions pack --extra-source=stats.js --force
   ```

2. Install the packed bundle:
   ```bash
   gnome-extensions install --force cpu-ram-monitor@local.shell-extension.zip
   ```

3. Log out and log back in (on Wayland), then enable it:
   ```bash
   gnome-extensions enable cpu-ram-monitor@local
   ```

## Managing & Uninstalling

- **Disable:**
  ```bash
  gnome-extensions disable cpu-ram-monitor@local
  ```
- **Check status / logs:**
  ```bash
  gnome-extensions info cpu-ram-monitor@local
  journalctl -f -o cat /usr/bin/gnome-shell
  ```
- **Uninstall:**
  ```bash
  gnome-extensions uninstall cpu-ram-monitor@local
  # Or if installed via symlink:
  rm ~/.local/share/gnome-shell/extensions/cpu-ram-monitor@local
  ```
# cpuram-extentsion-fedora
