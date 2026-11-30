"""Identify documentation-only pull requests from the checked-out merge."""

import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args])


def docs_only(base, head):
    # GitHub checks out a synthetic merge for ordinary pull_request runs.
    # When the checkout differs from the event, keep the full suite.
    if git("show", "-s", "--format=%P", "HEAD").split() != [
        base.encode(),
        head.encode(),
    ]:
        return False
    changes = git("diff", "--raw", "--no-renames", "-z", "HEAD^1", "HEAD", "--")
    if not changes:
        return False
    fields = changes.rstrip(b"\0").split(b"\0")
    for metadata, path in zip(fields[::2], fields[1::2], strict=True):
        old_mode, new_mode, _, _, status = metadata.removeprefix(b":").split()
        if status not in (b"A", b"D", b"M"):
            return False
        if {old_mode, new_mode} - {b"000000", b"100644"}:
            return False
        if path != b"README.md" and not (
            path.startswith(b"docs/") and path.endswith(b".md")
        ):
            return False
    return True


if __name__ == "__main__":
    print("true" if docs_only(*sys.argv[1:]) else "false")
