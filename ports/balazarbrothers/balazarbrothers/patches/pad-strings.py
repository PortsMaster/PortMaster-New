# -*- coding: utf-8 -*-
# Rewrites the tutorial's keyboard hints in the en/fr/de .po files to the port's pad buttons.
# Usage: python3 pad-strings.py <BalazarBrothers source dir>   (then run msgfmt on each .po)
import os, sys

RULES = {
    "en": [
        ("RIGHT SHIFT (or RIGHT CTRL, or joypad BUTTON 2)", "A (or R1)"),
        ("LEFT SHIFT (or LEFT CTRL, or joypad BUTTON 1)", "B (or L1)"),
        ("RIGHT-SHIFT", "A"),
        ("RIGHT SHIFT", "A"),
        ("LEFT SHIFT", "B"),
        ("the corresponding SHIFT key", "the corresponding button (A or B)"),
        ("with the UP, DOWN, LEFT and RIGHT keys, or the PADDLE of the joypad", "with the D-PAD or the left stick"),
        ("rapidly press these keys", "rapidly press these directions"),
        ("press 'Escape' or the letter 'q'", "press SELECT"),
        ("You can then choose between restarting the current world from the first level, or saving the current position.", "Your position is saved. To restart the current level, hold R2 (this costs a chest)."),
    ],
    "fr": [
        ("SHIFT DROIT (ou CTRL DROIT, ou le BOUTON 2 du joypad)", "A (ou R1)"),
        ("SHIFT GAUCHE (ou CTRL GAUCHE, ou le BOUTON 1 du joypad)", "B (ou L1)"),
        ("SHIFT DROIT", "A"),
        ("SHIFT GAUCHE", "B"),
        ("sa touche SHIFT", "son bouton (A ou B)"),
        ("les touches HAUT, BAS, GAUCHE, DROITE, ou la MANETTE du joypad", "la CROIX directionnelle ou le stick gauche"),
        ("sur les touches de direction", "sur les directions"),
        ("appuie sur 'Échap' ou sur la lettre 'q'", "appuie sur SELECT"),
        ("Tu peux ensuite choisir entre recommencer le monde à zéro ou sauvegarder.", "Ta position est sauvegardée. Pour recommencer le niveau, maintiens R2 (cela coûte un coffre)."),
    ],
    "de": [
        ("SHIFT RECHTS (oder STRG RECHTS oder JOYSTICK BUTTON 2)", "A (oder R1)"),
        ("SHIFT LINKS (oder STRG LINKS oder JOYSTICK BUTTON 1)", "B (oder L1)"),
        ("SHIFT RECHTS", "A"),
        ("SHIFT LINKS", "B"),
        ("die dazugehörige SHIFT-Taste", "den dazugehörigen Knopf (A oder B)"),
        ("mit den Pfeiltasten LINKS, RECHTS, HOCH und RUNTER und dem Joystick", "mit dem STEUERKREUZ oder dem linken Stick"),
        ("drücke eine der Tasten mehrmals", "drücke eine Richtung mehrmals"),
        ("drücke 'Escape' oder 'Q'", "drücke SELECT"),
        ("Du kannst dann entweder die aktuelle Welt mit dem ersten Level neu starten oder den Spielstand speichern und beim selben Level wieder anfangen.", "Dein Spielstand wird gespeichert. Um das Level neu zu starten, halte R2 gedrückt (das kostet eine Truhe)."),
    ],
}

root = sys.argv[1]
for lang, rules in RULES.items():
    path = os.path.join(root, "locale", lang, "LC_MESSAGES", "balazar_brothers.po")
    text = open(path, encoding="latin-1").read()
    for old, new in rules:
        if old not in text:
            sys.exit("%s: not found: %r" % (lang, old))
        text = text.replace(old, new)
    open(path, "w", encoding="latin-1").write(text)
    print("patched", path)
