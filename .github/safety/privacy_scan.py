"""Privacy check for the repo and its fixtures. Standard library only.

Usage: python3 -I .github/safety/privacy_scan.py [ROOT]   (exit 1 on any finding)

1. Generic patterns: e-mail addresses other than noreply or reserved test-domain ones, and absolute home
   paths (home directories of real users); the demo user is allowed.
2. The private deny list: one term per line in the FK_DENY environment variable
   (an Actions secret), never a file.

Font files (.ttf, .otf, .woff, .woff2 that also start with a font signature) get the deny list only:
their glyph bytes often happen to look like e-mail addresses (Wake-Up-Schedule's Outfit and Nunito
did), and a font holds no user data. A text file merely named like a font gets every check.

An empty deny list fails closed in GitHub Actions (GITHUB_ACTIONS is "true"): a run that should have
had the secret but didn't (it was never set, or a fork pull request, which GitHub gives no secrets)
must not pass as if it had been scanned. The one exception is a public repository, read from the
run's own event file (GITHUB_EVENT_PATH, repository.private is false): public repos never get the
deny list, since anyone can read their Actions logs, so they run the generic patterns only. If the
event file can't be read, the repo counts as private. Local runs with no deny list skip it and say so.

Prints only the file and line number, never the matched text.
"""
import json
import os
import re
import sys

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
HOME_PATH = re.compile(r"(?:/home/|/Users/|[A-Za-z]:\\Users\\)([A-Za-z0-9._-]+)")
SKIP_DIRS = {".git", "__pycache__"}
ALLOWED_HOME_USERS = {"demo"}
DENY_LIST_ONLY = (".ttf", ".otf", ".woff", ".woff2")
FONT_SIGNATURES = (b"\x00\x01\x00\x00", b"true", b"OTTO", b"wOFF", b"wOF2")
# Reserved test domains (RFC 2606 and 6761) can never belong to a real person.
RESERVED_DOMAINS = {"example.com", "example.org", "example.net"}
RESERVED_SUFFIXES = (".invalid", ".test", ".example")


def reserved(address):
    domain = address.rsplit("@", 1)[1].lower()
    return domain in RESERVED_DOMAINS or domain.endswith(RESERVED_SUFFIXES)


def deny_terms(raw):
    return [t.strip().lower() for t in (raw or "").splitlines() if t.strip()]


def scan_text(text, terms, generic=True):
    """Yield (kind, line number) for each finding. generic=False checks the deny list only."""
    for number, line in enumerate(text.splitlines(), 1):
        for match in EMAIL.finditer(line) if generic else ():
            address = match.group(0)
            if "noreply" not in address.lower() and not reserved(address):
                yield "email", number
        for match in HOME_PATH.finditer(line) if generic else ():
            if match.group(1) not in ALLOWED_HOME_USERS:
                yield "home path", number
        lowered = line.lower()
        if any(term in lowered for term in terms):
            yield "deny list", number


def scan_tree(root, terms):
    hits = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for filename in filenames:
            if filename in SKIP_DIRS:  # a worktree's `.git` is a file naming the main checkout's path
                continue
            path = os.path.join(dirpath, filename)
            with open(path, "rb") as handle:
                data = handle.read()
            text = data.decode("utf-8", errors="replace")
            font = filename.lower().endswith(DENY_LIST_ONLY) and data.startswith(FONT_SIGNATURES)
            generic = not font
            for kind, number in scan_text(text, terms, generic):
                hits.append((path, number, kind))
    return hits


def repo_is_public(environ):
    """True only when the Actions event file says the repository is public."""
    path = environ.get("GITHUB_EVENT_PATH")
    if not path:
        return False
    try:
        with open(path, "rb") as handle:
            event = json.load(handle)
    except (OSError, ValueError):
        return False
    repository = event.get("repository") if isinstance(event, dict) else None
    return isinstance(repository, dict) and repository.get("private") is False


def empty_deny_list(environ):
    """What to do with no deny list: (exit code or None to go on, message)."""
    if environ.get("GITHUB_ACTIONS") != "true":
        return None, "privacy scan: FK_DENY is empty, deny-list check skipped (local run)"
    if repo_is_public(environ):
        return None, "privacy scan: public repository, deny list not used, generic patterns only"
    return 1, ("privacy scan: FK_DENY is empty in a private repo's CI run (secret not set, "
               "or a fork pull request); failing closed")


def main(argv, environ=None):
    environ = os.environ if environ is None else environ
    root = argv[1] if len(argv) > 1 else "."
    terms = deny_terms(environ.get("FK_DENY"))
    if not terms:
        code, message = empty_deny_list(environ)
        print(message)
        if code is not None:
            return code
    hits = scan_tree(root, terms)
    for path, number, kind in hits:
        print("%s:%d: %s" % (os.path.relpath(path, root), number, kind))
    if hits:
        print("privacy scan: %d finding(s)" % len(hits))
        return 1
    print("privacy scan: clean")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
