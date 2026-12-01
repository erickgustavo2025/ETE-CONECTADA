"""Classify pull request changes from the checked-out merge.

python3 classify-pr.py BASE HEAD          -> true if only documentation changed
python3 classify-pr.py images BASE HEAD   -> true if nothing used by the image
                                             workflow changed
"""

import subprocess
import sys

# Paths that never reach the Docker images nor the image workflow. Anything
# not listed here (including new folders) keeps the image workflow running.
IMAGE_UNRELATED = (
    b".github/workflows/ci.yml",
    b".github/workflows/security.yml",
    b".github/workflows/dependency-audit.yml",
    b".github/scripts/start-test-db.sh",
    b".github/scripts/test-backup.sh",
)
IMAGE_UNRELATED_PREFIXES = (
    b"apps/portal/tests/",
    b"apps/site/tests/",
    # Testes HTTP e de banco do portal; nenhum entra na imagem nem no laboratório.
    b"apps/portal/scripts/test-",
)


def git(*args):
    return subprocess.check_output(["git", *args])


def regular_changes(base, head):
    """Changed paths, or None when the PR must keep every check."""
    # GitHub checks out a synthetic merge for ordinary pull_request runs.
    # When the checkout differs from the event, keep the full suite.
    if git("show", "-s", "--format=%P", "HEAD").split() != [
        base.encode(),
        head.encode(),
    ]:
        return None
    changes = git("diff", "--raw", "--no-renames", "-z", "HEAD^1", "HEAD", "--")
    if not changes:
        return None
    fields = changes.rstrip(b"\0").split(b"\0")
    paths = []
    for metadata, path in zip(fields[::2], fields[1::2], strict=True):
        old_mode, new_mode, _, _, status = metadata.removeprefix(b":").split()
        if status not in (b"A", b"D", b"M"):
            return None
        if {old_mode, new_mode} - {b"000000", b"100644"}:
            return None
        paths.append(path)
    return paths


def is_doc(path):
    return path == b"README.md" or (
        path.startswith(b"docs/") and path.endswith(b".md")
    )


def docs_only(base, head):
    paths = regular_changes(base, head)
    return paths is not None and all(is_doc(path) for path in paths)


def images_unaffected(base, head):
    paths = regular_changes(base, head)
    return paths is not None and all(
        is_doc(path)
        or path in IMAGE_UNRELATED
        or path.startswith(IMAGE_UNRELATED_PREFIXES)
        for path in paths
    )


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["images"]:
        result = images_unaffected(*args[1:])
    else:
        result = docs_only(*args)
    print("true" if result else "false")
