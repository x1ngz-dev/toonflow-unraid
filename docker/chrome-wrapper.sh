#!/bin/sh
# Chrome's namespace sandbox cannot initialize under Docker's default seccomp profile.
# Keep the Toonflow process non-root and avoid granting SYS_ADMIN to the container.
exec /usr/bin/google-chrome-stable --no-sandbox --disable-setuid-sandbox --disable-dev-shm-usage "$@"
