import { FILES_FOLLOW } from "../desktop.ts";

/**
 * The start of a restricted app (PLAN.md, "Restricted apps"): a script around bubblewrap, so that the start menu
 * entry works without Imageladen and anybody can read what the app may do. The app gets a home folder of its own; of
 * the user's files it sees the downloads and those it is opened with. It keeps the network, the screen, sound and
 * the graphics card. The session bus stays out: over it an app could start programs outside.
 */

export type Launcher = { name: string; file: string; home: string };

/** A text as one word of a shell command */
export const shellWord = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

const SCRIPT = `
args=(
  --unshare-pid --unshare-uts --unshare-cgroup-try --new-session
  --proc /proc --dev /dev --ro-bind /sys /sys
  --ro-bind /usr /usr --ro-bind /etc /etc
  --bind "$own/tmp" /tmp
  --bind "$own/home" "$HOME"
  --ro-bind "$file" /app.AppImage
  --dir "$run" --chmod 0700 "$run"
  --chdir "$HOME"
  --unsetenv DBUS_SESSION_BUS_ADDRESS
  # Mounting the AppImage needs rights the app does not get here: it unpacks itself
  --setenv APPIMAGE_EXTRACT_AND_RUN 1
)

# Links to /usr on most distributions, folders on others
for path in /bin /sbin /lib /lib32 /lib64; do
  if [ -L "$path" ]; then args+=(--symlink "$(readlink "$path")" "$path")
  elif [ -d "$path" ]; then args+=(--ro-bind "$path" "$path"); fi
done
# Name servers, the programs of NixOS and Guix, libraries of the graphics driver
for path in /opt /nix /gnu /run/systemd/resolve /run/NetworkManager /run/resolvconf /run/opengl-driver /run/current-system; do
  args+=(--ro-bind-try "$path" "$path")
done
for path in /dev/dri /dev/nvidia*; do args+=(--dev-bind-try "$path" "$path"); done

# Screen and sound
wayland="\${WAYLAND_DISPLAY:-wayland-0}"
case "$wayland" in /*) ;; *) wayland="$run/$wayland" ;; esac
xauthority="\${XAUTHORITY:-$HOME/.Xauthority}"
for path in "$wayland" "$run/pulse/native" /tmp/.X11-unix "$xauthority" \\
  "$HOME/.local/share/fonts" "$HOME/.config/fontconfig"; do
  args+=(--ro-bind-try "$path" "$path")
done

# The user's downloads
downloads="$(xdg-user-dir DOWNLOAD 2>/dev/null || true)"
[ -n "$downloads" ] && [ "$downloads" != "$HOME" ] && [ "$downloads" != "$HOME/" ] || downloads="$HOME/Downloads"
args+=(--bind-try "$downloads" "$downloads")

# The files the user opens: those behind the last mark. What stands before it comes from the app, which must not
# choose files for itself
own_arguments=()
files=()
marked=
for argument in "$@"; do
  if [ "$argument" = ${FILES_FOLLOW} ]; then
    own_arguments+=(\${files[@]+"\${files[@]}"})
    files=()
    marked=1
  else
    files+=("$argument")
  fi
done

# In the downloads the app can make links; one that leads out of them is not followed
shared="$(realpath -m -- "$downloads")"
leads_out() {
  case "$2/" in "$shared"/*) return 1 ;; esac
  local folder="$1"
  while [ "$folder" != / ]; do
    folder="$(dirname -- "$folder")"
    case "$(realpath -m -- "$folder")/" in "$shared"/*) return 0 ;; esac
  done
  return 1
}
if [ -n "$marked" ]; then
  for argument in \${files[@]+"\${files[@]}"}; do
    path="$argument"
    case "$path" in
      file://*)
        path="\${path#file://}"
        path="$(printf '%b' "\${path//%/\\\\x}")" ;;
    esac
    case "$path" in /*) ;; *) continue ;; esac
    [ -f "$path" ] || continue
    target="$(realpath -- "$path")"
    leads_out "$path" "$target" || args+=(--bind "$target" "$path")
  done
fi
set -- \${own_arguments[@]+"\${own_arguments[@]}"} \${files[@]+"\${files[@]}"}

exec bwrap "\${args[@]}" -- /app.AppImage "$@"
`;

/** `home` is the folder of this app's own: its home folder and a place for temporary files lie in it */
export const launcherScript = ({ name, file, home }: Launcher): string =>
  `#!/usr/bin/env bash
# Written by Imageladen, and again with every update: starts ${name.replace(/[\r\n]+/g, " ")} without access to your files
set -eu
file=${shellWord(file)}
own=${shellWord(home)}
run="\${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
mkdir -p "$own/home" "$own/tmp"
${SCRIPT}`;
