"""Tapa los secretos del sandbox en lo que se va a traer de una corrida (lo ejecuta cloud-runs.js en el sandbox).

El agente puede leer la sesión de Figma y copiarla en su transcripción o en el proyecto. Este script lee los tokens que
guarda Claude Code en el sandbox y los sustituye en los archivos de la carpeta. Escribe solo cuántos archivos tocó.

  python3 redact-results.py <carpeta> [<credenciales>]
"""
import json
import os
import sys

MASK = b"[oculto]"
MIN_LENGTH = 12
SECRET_KEYS = ("token", "secret", "code", "verifier")


def secrets_in(node, key=""):
    if isinstance(node, dict):
        for name, value in node.items():
            yield from secrets_in(value, name.lower())
    elif isinstance(node, list):
        for value in node:
            yield from secrets_in(value, key)
    elif isinstance(node, str) and len(node) >= MIN_LENGTH and any(word in key for word in SECRET_KEYS):
        yield node.encode()


def main():
    folder = sys.argv[1]
    source = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser("~/.claude/.credentials.json")
    secrets = []
    if os.path.exists(source):
        with open(source, "rb") as handle:
            # Los largos primero: uno puede contener a otro.
            secrets = sorted(set(secrets_in(json.load(handle))), key=len, reverse=True)
    touched = 0
    for root, _, files in os.walk(folder):
        for name in files:
            file = os.path.join(root, name)
            if os.path.islink(file):
                continue
            with open(file, "rb") as handle:
                before = handle.read()
            after = before
            for secret in secrets:
                after = after.replace(secret, MASK)
            if after != before:
                touched += 1
                with open(file, "wb") as handle:
                    handle.write(after)
    print(f"redacted={touched}")


main()
